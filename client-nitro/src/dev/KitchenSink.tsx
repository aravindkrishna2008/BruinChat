import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ActivityIndicator, BlurView, Dimensions, FlatList, Icon, Image, Keyboard, KeyboardAvoidingView, LinearGradient, Modal,
  Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput,
  TouchableOpacity, useColorScheme, useSafeAreaInsets, useWindowDimensions, View, type FlatListHandle, type IoniconName,
} from '../ui'
import { Alert, AsyncStorage, appVersion, FileSystem, ImagePicker, Linking, SecureStore, showActionSheet, VideoThumbnails } from '../platform'
import { bchatNative } from '../ui/native'

const fonts = { regular: 'Quicksand_500Medium', medium: 'Quicksand_600SemiBold', bold: 'Quicksand_700Bold' }

const iconNames: IoniconName[] = [
  'add', 'arrow-back', 'arrow-undo', 'arrow-undo-outline', 'ban-outline', 'bulb-outline', 'car-outline', 'chatbubble-outline',
  'chatbubbles', 'checkmark', 'checkmark-circle', 'checkmark-circle-outline', 'close', 'fast-food-outline', 'flag-outline',
  'football-outline', 'hand-left-outline', 'happy-outline', 'heart-outline', 'home', 'logo-google', 'paw-outline', 'pencil',
  'people-outline', 'person', 'person-circle-outline', 'school-outline', 'search', 'settings', 'shield-checkmark', 'time-outline',
  'trash-outline',
]

const pages = ['visual', 'input', 'services', 'media', 'list'] as const
type Page = (typeof pages)[number]

function launchPage(): Page {
  const args = bchatNative().launchArguments
  const index = args.indexOf('-BChatKitchenSinkPage')
  const requested = index >= 0 ? args[index + 1] : undefined
  return pages.find((page) => page === requested) ?? 'visual'
}

function Section(props: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{props.title}</Text>
      {props.children}
    </View>
  )
}

function Button(props: { label: string; onPress: () => void; tone?: 'primary' | 'danger' }) {
  return (
    <TouchableOpacity
      style={[styles.button, props.tone === 'danger' && { backgroundColor: '#d64545' }]}
      onPress={props.onPress}
      activeOpacity={0.6}
    >
      <Text style={styles.buttonText}>{props.label}</Text>
    </TouchableOpacity>
  )
}

function VisualPage() {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Section title="Quicksand fonts">
        <Text style={{ fontFamily: fonts.regular, fontSize: 20 }}>Quicksand 500 Medium</Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 20 }}>Quicksand 600 SemiBold</Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 20 }}>Quicksand 700 Bold</Text>
        <Text style={{ fontSize: 20 }}>System font for comparison</Text>
        <Text style={[styles.body, { marginTop: 6 }]}>
          Nested spans: <Text style={{ fontFamily: fonts.bold, color: '#2774AE' }}>bold blue</Text>, <Text style={{ textDecorationLine: 'underline' }}>underlined</Text> and <Text style={{ color: '#d64545', fontSize: 18 }}>big red</Text>.
        </Text>
        <Text style={[styles.body, { textTransform: 'uppercase', letterSpacing: 2 }]}>uppercase with letter spacing</Text>
        <Text numberOfLines={1} style={styles.body}>One line only: this sentence is long enough that it must be truncated with an ellipsis at the end.</Text>
      </Section>

      <Section title="Styles: arrays, radius, shadow, borders">
        <View style={styles.row}>
          <View style={[styles.card, styles.shadow]}><Text style={styles.body}>Shadow card</Text></View>
          <View style={[styles.card, { borderWidth: 2, borderColor: '#2774AE', borderRadius: 16 }]}><Text style={styles.body}>Border 2</Text></View>
        </View>
        <View style={styles.row}>
          <View style={[styles.card, { borderBottomWidth: 3, borderBottomColor: '#FFD100', borderRadius: 0 }]}><Text style={styles.body}>Bottom border</Text></View>
          <View style={[styles.card, { backgroundColor: '#2774AE', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 6 }]}>
            <Text style={[styles.body, { color: 'white' }]}>Bubble 20/6</Text>
          </View>
        </View>
        <View style={styles.row}>
          <View style={[styles.card, { opacity: 0.5, backgroundColor: '#ffe9a8' }]}><Text style={styles.body}>Opacity 0.5</Text></View>
          <View style={[styles.card, { transform: [{ rotate: '-6deg' }], backgroundColor: '#dff0ff' }]}><Text style={styles.body}>Rotated</Text></View>
        </View>
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: '#999', marginVertical: 8 }} />
        <View style={{ height: 40, borderRadius: 8, overflow: 'hidden', backgroundColor: '#eee' }}>
          <View style={[StyleSheet.absoluteFill, { right: '40%', backgroundColor: '#8bc34a' }]} />
          <Text style={[styles.body, { margin: 10 }]}>absoluteFill + percent inset</Text>
        </View>
      </Section>

      <Section title="LinearGradient and BlurView">
        <LinearGradient colors={['#2774AE', '#FFD100']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradient}>
          <Text style={[styles.body, { color: 'white', fontFamily: fonts.bold }]}>Diagonal gradient</Text>
        </LinearGradient>
        <View style={styles.blurStage}>
          <LinearGradient colors={['#ff5f6d', '#ffc371', '#47c1ff']} style={StyleSheet.absoluteFill} />
          <Text style={styles.blurBackdropText}>BLUR</Text>
          <View style={styles.row}>
            <BlurView intensity={40} tint="light" style={styles.blurBox}><Text style={styles.body}>light 40</Text></BlurView>
            <BlurView intensity={40} tint="dark" style={styles.blurBox}><Text style={[styles.body, { color: 'white' }]}>dark 40</Text></BlurView>
            <BlurView intensity={100} tint="default" style={styles.blurBox}><Text style={styles.body}>100</Text></BlurView>
          </View>
        </View>
      </Section>

      <Section title={`Icons (${iconNames.length})`}>
        <View style={styles.iconGrid}>
          {iconNames.map((name) => (
            <View key={name} style={styles.iconCell}>
              <Icon name={name} size={26} color="#2774AE" />
              <Text style={styles.iconLabel} numberOfLines={1}>{name}</Text>
            </View>
          ))}
        </View>
      </Section>
    </ScrollView>
  )
}

function InputPage() {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [submits, setSubmits] = useState(0)
  const [focus, setFocus] = useState('none')
  const [limited, setLimited] = useState('')
  const [pressCount, setPressCount] = useState(0)
  const [longCount, setLongCount] = useState(0)
  const [touchCount, setTouchCount] = useState(0)
  const [touchLong, setTouchLong] = useState(0)
  const [enabled, setEnabled] = useState(false)
  const passwordRef = useRef<{ focus(): void } | null>(null)
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Section title="TextInput">
          <TextInput
            style={styles.input}
            placeholder="Name"
            placeholderTextColor="#9a9a9a"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => { setSubmits((n) => n + 1); passwordRef.current?.focus() }}
            onFocus={() => setFocus('name')}
            onBlur={() => setFocus('none')}
          />
          <TextInput
            ref={passwordRef as never}
            style={[styles.input, { color: '#2774AE', fontFamily: fonts.bold }]}
            placeholder="Password"
            placeholderTextColor="#9a9a9a"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            returnKeyType="done"
            onSubmitEditing={() => setSubmits((n) => n + 1)}
            onFocus={() => setFocus('password')}
          />
          <TextInput style={styles.input} placeholder="maxLength 5" maxLength={5} value={limited} onChangeText={setLimited} keyboardType="number-pad" />
          <TextInput style={[styles.input, { height: undefined, minHeight: 60 }]} placeholder="Multiline" multiline />
          <Text style={styles.status}>{`Name: "${name}" | password length: ${password.length} | maxLength: "${limited}"`}</Text>
          <Text style={styles.status}>{`Submits: ${submits} | focused: ${focus}`}</Text>
          <Button label="Keyboard.dismiss()" onPress={() => Keyboard.dismiss()} />
        </Section>

        <Section title="Pressable and TouchableOpacity">
          <Pressable
            onPress={() => setPressCount((n) => n + 1)}
            onLongPress={() => setLongCount((n) => n + 1)}
            style={({ pressed }) => [styles.button, { backgroundColor: pressed ? '#174a70' : '#2774AE' }]}
          >
            <Text style={styles.buttonText}>Pressable</Text>
          </Pressable>
          <Text style={styles.status}>{`Pressable press: ${pressCount} | long: ${longCount}`}</Text>
          <TouchableOpacity style={styles.button} onPress={() => setTouchCount((n) => n + 1)} onLongPress={() => setTouchLong((n) => n + 1)}>
            <Text style={styles.buttonText}>TouchableOpacity</Text>
          </TouchableOpacity>
          <Text style={styles.status}>{`Touchable press: ${touchCount} | long: ${touchLong}`}</Text>
        </Section>

        <Section title="Switch and ActivityIndicator">
          <View style={styles.row}>
            <Switch value={enabled} onValueChange={setEnabled} trackColor={{ false: '#ccc', true: '#2774AE' }} />
            <Text style={styles.status}>{`Switch: ${enabled ? 'on' : 'off'}`}</Text>
            <Switch value disabled />
          </View>
          <View style={styles.row}>
            <ActivityIndicator />
            <ActivityIndicator size="large" color="#2774AE" />
            <ActivityIndicator size="large" color="#d64545" animating={enabled} hidesWhenStopped={false} />
          </View>
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function ServicesPage() {
  const [alertChoice, setAlertChoice] = useState('none')
  const [sheetChoice, setSheetChoice] = useState('none')
  const [stored, setStored] = useState('loading')
  const [modal, setModal] = useState(false)
  const [modalShown, setModalShown] = useState(0)
  const [light, setLight] = useState(false)
  const scheme = useColorScheme()
  const window = useWindowDimensions()
  const insets = useSafeAreaInsets()

  const load = async () => {
    const async = await AsyncStorage.getItem('ks.async')
    const secure = await SecureStore.getItemAsync('ks.secure').catch((error: unknown) => `error ${String(error)}`)
    setStored(`Async: ${async ?? 'null'} | Secure: ${secure ?? 'null'}`)
  }
  useEffect(() => { void load() }, [])

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <StatusBar style={light ? 'light' : 'dark'} />
      <Section title="Alert and action sheet">
        <Button label="Alert with 3 buttons" onPress={() => Alert.alert('Delete chat?', 'This removes the chat for you.', [
          { text: 'Cancel', style: 'cancel', onPress: () => setAlertChoice('Cancel') },
          { text: 'Archive', onPress: () => setAlertChoice('Archive') },
          { text: 'Delete', style: 'destructive', onPress: () => setAlertChoice('Delete') },
        ])} />
        <Text style={styles.status}>{`Alert chose: ${alertChoice}`}</Text>
        <Button label="Action sheet" onPress={async () => {
          const index = await showActionSheet({ title: 'Message', message: 'Choose an action', options: [
            { text: 'Reply' }, { text: 'Report', style: 'destructive' }, { text: 'Cancel', style: 'cancel' },
          ] })
          setSheetChoice(index === null ? 'null' : String(index))
        }} />
        <Text style={styles.status}>{`Sheet index: ${sheetChoice}`}</Text>
      </Section>

      <Section title="AsyncStorage and SecureStore">
        <Text style={styles.status}>{stored}</Text>
        <Button label="Write both" onPress={async () => {
          const stamp = `v${Date.now() % 100000}`
          await AsyncStorage.setItem('ks.async', stamp)
          await SecureStore.setItemAsync('ks.secure', `s-${stamp}`, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY })
            .catch((error: unknown) => setStored(`SecureStore write error ${String(error)}`))
          await load()
        }} />
        <Button label="Clear both" tone="danger" onPress={async () => {
          await AsyncStorage.multiRemove(['ks.async'])
          await SecureStore.deleteItemAsync('ks.secure').catch(() => {})
          await load()
        }} />
      </Section>

      <Section title="Modal, StatusBar and Linking">
        <Button label="Open modal" onPress={() => setModal(true)} />
        <Text style={styles.status}>{`Modal onShow count: ${modalShown}`}</Text>
        <Button label={`StatusBar style: ${light ? 'light' : 'dark'}`} onPress={() => setLight((v) => !v)} />
        <Button label="Open https://example.com" onPress={() => { void Linking.openURL('https://example.com') }} />
      </Section>

      <Section title="Environment">
        <Text style={styles.status}>{`Platform.OS ${Platform.OS} | select ${Platform.select({ ios: 'ios-value', default: 'other' })}`}</Text>
        <Text style={styles.status}>{`appVersion ${appVersion} | colorScheme ${scheme}`}</Text>
        <Text style={styles.status}>{`window ${Math.round(window.width)}x${Math.round(window.height)} | screen ${Dimensions.get('screen').width}`}</Text>
        <Text style={styles.status}>{`insets top ${insets.top} bottom ${insets.bottom} | hairline ${StyleSheet.hairlineWidth.toFixed(3)}`}</Text>
      </Section>

      <Modal visible={modal} transparent animationType="fade" onRequestClose={() => setModal(false)} onShow={() => setModalShown((n) => n + 1)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.shadow]}>
            <Text style={[styles.sectionTitle, { textAlign: 'center' }]}>Modal content</Text>
            <Text style={styles.body}>{`Shared React state: alert chose ${alertChoice}`}</Text>
            <Button label="Close modal" onPress={() => setModal(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  )
}

type Picked = { uri: string; type: string; fileSize: number; width: number; height: number; duration: number | null }

function MediaPage() {
  const [status, setStatus] = useState('idle')
  const [picked, setPicked] = useState<Picked | null>(null)
  const [info, setInfo] = useState('')
  const [thumb, setThumb] = useState<{ uri: string; width: number; height: number } | null>(null)

  const pick = async (mediaTypes: ImagePicker.MediaType[]) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    setStatus(`permission ${permission.status} (${permission.accessPrivileges ?? '-'})`)
    if (!permission.granted) return
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes, quality: 0.85 })
      if (result.canceled) {
        setStatus('canceled')
        return
      }
      const asset = result.assets[0]!
      setPicked(asset)
      setStatus(`picked ${asset.type}`)
      const stat = await FileSystem.getInfoAsync(asset.uri)
      setInfo(stat.exists ? `getInfoAsync: exists, size ${stat.size}, dir ${stat.isDirectory}` : 'getInfoAsync: missing')
      if (asset.type === 'video') {
        const thumbnail = await VideoThumbnails.getThumbnailAsync(asset.uri, { time: 0 })
        setThumb(thumbnail)
      }
    } catch (error) {
      setStatus(`error ${String(error)}`)
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Section title="Image picker">
        <Button label="Pick photo" onPress={() => { void pick(['images']) }} />
        <Button label="Pick video" onPress={() => { void pick(['videos']) }} />
        <Text style={styles.status}>{`Status: ${status}`}</Text>
        {picked && (
          <>
            <Text style={styles.status} numberOfLines={3}>{`uri: ${picked.uri}`}</Text>
            <Text style={styles.status}>{`fileSize: ${picked.fileSize} | ${picked.width}x${picked.height}${picked.duration ? ` | ${Math.round(picked.duration)} ms` : ''}`}</Text>
            <Text style={styles.status}>{info}</Text>
            {picked.type === 'image' && <Image source={{ uri: picked.uri }} style={styles.preview} resizeMode="cover" />}
          </>
        )}
        {thumb && (
          <>
            <Text style={styles.status}>{`Thumbnail ${thumb.width}x${thumb.height}`}</Text>
            <Image source={{ uri: thumb.uri }} style={styles.preview} resizeMode="contain" />
          </>
        )}
      </Section>
      <Section title="Remote image (source uri)">
        <Image source={{ uri: 'https://picsum.photos/id/1025/400/300' }} style={[styles.preview, { borderRadius: 12 }]} />
      </Section>
    </ScrollView>
  )
}

const rows = Array.from({ length: 200 }, (_, index) => ({ id: `row-${index}`, title: `Row ${index + 1}`, tall: index % 7 === 0 }))

function ListPage() {
  const list = useRef<FlatListHandle | null>(null)
  const [offset, setOffset] = useState(0)
  const [endReached, setEndReached] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshes, setRefreshes] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.row, { paddingHorizontal: 16, paddingTop: 8 }]}>
        <Button label="Index 150" onPress={() => list.current?.scrollToIndex({ index: 150, viewPosition: 0 })} />
        <Button label="End" onPress={() => list.current?.scrollToEnd()} />
        <Button label="Top" onPress={() => list.current?.scrollToOffset({ offset: 0 })} />
      </View>
      <Text style={[styles.status, { paddingHorizontal: 16 }]}>{`y ${Math.round(offset)} | endReached ${endReached} | refreshes ${refreshes} | selected ${selected ?? '-'}`}</Text>
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(item) => item.id}
        extraData={selected}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListHeaderComponent={<Text style={[styles.sectionTitle, { padding: 16 }]}>200 rows</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => setSelected(item.title)} style={[styles.listRow, selected === item.title && { backgroundColor: '#dff0ff' }]}>
            <Icon name="chatbubble-outline" size={20} color="#2774AE" />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.body}>{item.title}</Text>
              {item.tall && <Text style={styles.status}>Every seventh row has a second line</Text>}
            </View>
          </TouchableOpacity>
        )}
        onScroll={(event) => setOffset(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={50}
        onEndReached={() => setEndReached((n) => n + 1)}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor="#2774AE" onRefresh={() => {
          setRefreshing(true)
          setTimeout(() => { setRefreshing(false); setRefreshes((n) => n + 1) }, 800)
        }} />}
      />
    </View>
  )
}

/** Exercises every src/ui primitive and src/platform service. Launch with `-BChatKitchenSink`. */
export function KitchenSink() {
  const [page, setPage] = useState<Page>(launchPage)
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.tabs}>
        {pages.map((name) => (
          <Pressable key={name} onPress={() => setPage(name)} style={[styles.tab, page === name && styles.tabActive]}>
            <Text style={[styles.tabText, page === name && { color: 'white' }]}>{name}</Text>
          </Pressable>
        ))}
      </View>
      {page === 'visual' && <VisualPage />}
      {page === 'input' && <InputPage />}
      {page === 'services' && <ServicesPage />}
      {page === 'media' && <MediaPage />}
      {page === 'list' && <ListPage />}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f7f9' },
  tabs: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#dde1e6' },
  tab: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  tabActive: { backgroundColor: '#2774AE' },
  tabText: { fontFamily: fonts.medium, fontSize: 14, color: '#2774AE' },
  page: { padding: 16, paddingBottom: 48 },
  section: { marginBottom: 20, backgroundColor: 'white', borderRadius: 14, padding: 14, gap: 8 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17, color: '#1b1f24' },
  body: { fontFamily: fonts.regular, fontSize: 15, color: '#1b1f24' },
  status: { fontFamily: fonts.medium, fontSize: 13, color: '#4a5560' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  card: { flex: 1, minHeight: 56, padding: 10, backgroundColor: 'white', borderRadius: 12, justifyContent: 'center' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  gradient: { height: 70, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  blurStage: { height: 110, borderRadius: 14, overflow: 'hidden', justifyContent: 'center', padding: 10 },
  blurBackdropText: { position: 'absolute', left: 20, top: 26, fontFamily: fonts.bold, fontSize: 52, color: '#1b1f24' },
  blurBox: { flex: 1, height: 70, borderRadius: 12, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  iconCell: { width: '25%', alignItems: 'center', paddingVertical: 6 },
  iconLabel: { fontFamily: fonts.regular, fontSize: 9, color: '#4a5560', marginTop: 2, paddingHorizontal: 2 },
  input: { height: 44, borderWidth: 1, borderColor: '#c7ccd1', borderRadius: 10, paddingHorizontal: 12, fontSize: 16, backgroundColor: 'white' },
  button: { backgroundColor: '#2774AE', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 15, color: 'white' },
  preview: { width: 200, height: 150, backgroundColor: '#e4e7eb' },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#dde1e6', backgroundColor: 'white' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 32 },
  modalCard: { backgroundColor: 'white', borderRadius: 16, padding: 20, gap: 12 },
})
