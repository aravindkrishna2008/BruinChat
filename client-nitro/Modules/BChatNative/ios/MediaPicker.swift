internal import AVFoundation
internal import Foundation
internal import NitroModules
internal import PhotosUI
internal import UIKit
internal import UniformTypeIdentifiers

/// expo-image-picker replacement: PHPicker for library selection, UIImagePickerController for
/// square editing and the camera. Results land in Caches/ImagePicker as file:// URIs.
final class MediaPicker: NSObject, PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
  private let options: NativePickerOptions
  private let completion: (Result<NativePickerResult, Error>) -> Void
  private var finished = false

  init(options: NativePickerOptions, completion: @escaping (Result<NativePickerResult, Error>) -> Void) {
    self.options = options
    self.completion = completion
  }

  private var wantsImages: Bool { options.mediaTypes.isEmpty || options.mediaTypes.contains("images") }
  private var wantsVideos: Bool { options.mediaTypes.contains("videos") }
  private var jpegQuality: CGFloat { CGFloat(min(max(options.quality, 0), 1)) }

  private func finish(_ result: Result<NativePickerResult, Error>) {
    guard finished == false else { return }
    finished = true
    DispatchQueue.main.async { self.completion(result) }
  }

  // MARK: Presentation

  @MainActor
  func presentLibrary(from presenter: UIViewController) {
    if options.allowsEditing {
      // PHPicker cannot crop. Like expo-image-picker, editing uses the legacy picker.
      presentImagePicker(source: .photoLibrary, from: presenter)
      return
    }
    var configuration = PHPickerConfiguration()
    configuration.preferredAssetRepresentationMode = .compatible
    configuration.selectionLimit = options.allowsMultipleSelection ? Int(options.selectionLimit) : 1
    if options.allowsMultipleSelection && options.orderedSelection {
      configuration.selection = .ordered
    }
    var filters: [PHPickerFilter] = []
    if wantsImages { filters.append(.images) }
    if wantsVideos { filters.append(.videos) }
    configuration.filter = filters.count == 1 ? filters[0] : .any(of: filters)
    let picker = PHPickerViewController(configuration: configuration)
    picker.delegate = self
    presenter.present(picker, animated: true)
  }

  @MainActor
  func presentCamera(from presenter: UIViewController) throws {
    guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
      throw RuntimeError("Camera not available on this device.")
    }
    presentImagePicker(source: .camera, from: presenter)
  }

  @MainActor
  private func presentImagePicker(source: UIImagePickerController.SourceType, from presenter: UIViewController) {
    let picker = UIImagePickerController()
    picker.sourceType = source
    var types: [String] = []
    if wantsImages { types.append(UTType.image.identifier) }
    if wantsVideos { types.append(UTType.movie.identifier) }
    picker.mediaTypes = types
    picker.allowsEditing = options.allowsEditing
    picker.videoQuality = .typeMedium
    if options.videoMaxDuration > 0 {
      picker.videoMaximumDuration = options.videoMaxDuration
    }
    picker.delegate = self
    presenter.present(picker, animated: true)
  }

  // MARK: PHPicker

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    guard results.isEmpty == false else {
      finish(.success(NativePickerResult(canceled: true, assets: [])))
      return
    }
    Task {
      do {
        var assets: [NativePickedAsset] = []
        for result in results {
          if let asset = try await self.load(result.itemProvider) {
            assets.append(asset)
          }
        }
        self.finish(.success(NativePickerResult(canceled: assets.isEmpty, assets: assets)))
      } catch {
        self.finish(.failure(error))
      }
    }
  }

  private func load(_ provider: NSItemProvider) async throws -> NativePickedAsset? {
    let baseName = (provider.suggestedName ?? UUID().uuidString) as NSString
    if wantsVideos, provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
      let copied = try await copyFileRepresentation(provider, type: .movie)
      defer { try? FileManager.default.removeItem(at: copied) }
      return try await exportVideo(from: copied, name: baseName.deletingPathExtension)
    }
    if wantsImages, provider.canLoadObject(ofClass: UIImage.self) {
      let data = try await loadImageData(provider)
      guard let image = UIImage(data: data) else { throw RuntimeError("Could not decode the selected image.") }
      return try writeImage(image, name: baseName.deletingPathExtension)
    }
    return nil
  }

  private func copyFileRepresentation(_ provider: NSItemProvider, type: UTType) async throws -> URL {
    return try await withCheckedThrowingContinuation { continuation in
      provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, error in
        guard let url else {
          continuation.resume(throwing: error ?? RuntimeError("The selected file is unavailable."))
          return
        }
        do {
          // The provider deletes its file when this callback returns.
          let destination = try FileURLs.cacheFile(directory: "ImagePicker", extension: url.pathExtension.isEmpty ? "mov" : url.pathExtension)
          try FileManager.default.copyItem(at: url, to: destination)
          continuation.resume(returning: destination)
        } catch {
          continuation.resume(throwing: error)
        }
      }
    }
  }

  private func loadImageData(_ provider: NSItemProvider) async throws -> Data {
    return try await withCheckedThrowingContinuation { continuation in
      provider.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, error in
        if let data {
          continuation.resume(returning: data)
        } else {
          continuation.resume(throwing: error ?? RuntimeError("The selected image is unavailable."))
        }
      }
    }
  }

  // MARK: UIImagePickerController

  func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
    picker.dismiss(animated: true)
    finish(.success(NativePickerResult(canceled: true, assets: [])))
  }

  func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
    picker.dismiss(animated: true)
    let mediaURL = info[.mediaURL] as? URL
    let image = (info[.editedImage] as? UIImage) ?? (info[.originalImage] as? UIImage)
    let name = ((info[.imageURL] as? URL)?.deletingPathExtension().lastPathComponent) ?? UUID().uuidString
    Task {
      do {
        let asset: NativePickedAsset
        if let mediaURL {
          asset = try await self.exportVideo(from: mediaURL, name: mediaURL.deletingPathExtension().lastPathComponent)
        } else if let image {
          asset = try self.writeImage(image, name: name)
        } else {
          throw RuntimeError("The picker returned no media.")
        }
        self.finish(.success(NativePickerResult(canceled: false, assets: [asset])))
      } catch {
        self.finish(.failure(error))
      }
    }
  }

  // MARK: Output

  private func writeImage(_ image: UIImage, name: String) throws -> NativePickedAsset {
    guard let data = image.jpegData(compressionQuality: jpegQuality) else {
      throw RuntimeError("Could not encode the selected image.")
    }
    let destination = try FileURLs.cacheFile(directory: "ImagePicker", extension: "jpg")
    try data.write(to: destination)
    let pixelWidth = image.size.width * image.scale
    let pixelHeight = image.size.height * image.scale
    return NativePickedAsset(
      uri: destination.absoluteString,
      type: "image",
      fileName: "\(name).jpg",
      mimeType: "image/jpeg",
      fileSize: Double(data.count),
      width: Double(pixelWidth),
      height: Double(pixelHeight),
      duration: nil
    )
  }

  /// Exports H.264 at up to 1280x720, matching expo-image-picker's `VideoExportPreset.H264_1280x720`.
  private func exportVideo(from source: URL, name: String) async throws -> NativePickedAsset {
    let asset = AVURLAsset(url: source)
    let destination = try FileURLs.cacheFile(directory: "ImagePicker", extension: "mp4")
    guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPreset1280x720) else {
      throw RuntimeError("Could not prepare the video export.")
    }
    try await session.export(to: destination, as: .mp4)
    let exported = AVURLAsset(url: destination)
    var width = 0.0
    var height = 0.0
    if let track = try await exported.loadTracks(withMediaType: .video).first {
      let (size, transform) = try await track.load(.naturalSize, .preferredTransform)
      let rect = CGRect(origin: .zero, size: size).applying(transform)
      width = Double(abs(rect.width))
      height = Double(abs(rect.height))
    }
    let duration = try await exported.load(.duration)
    let attributes = try FileManager.default.attributesOfItem(atPath: destination.path)
    let fileSize = (attributes[.size] as? NSNumber)?.doubleValue ?? 0
    return NativePickedAsset(
      uri: destination.absoluteString,
      type: "video",
      fileName: "\(name).mp4",
      mimeType: "video/mp4",
      fileSize: fileSize,
      width: width,
      height: height,
      duration: CMTimeGetSeconds(duration) * 1000
    )
  }
}
