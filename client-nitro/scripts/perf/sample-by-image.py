# Attributes the busy samples of a `sample` call graph to threads and binary images, using
# leaf frames and skipping blocking waits (1 sample ~ 1 ms of one thread at a 1 ms interval).
#   python3 scripts/perf/sample-by-image.py <sample.txt>
import re, sys, collections
IDLE = ("mach_msg2_trap", "__workq_kernreturn", "__psynch_cvwait", "__select", "semaphore_wait_trap",
        "kevent", "__semwait_signal", "__ulock_wait", "__psynch_mutexwait", "start_wqthread", "mach_msg_trap")
rows, on = [], False
for line in open(sys.argv[1], errors="replace"):
    if line.startswith("Call graph:"): on = True; continue
    if on and (line.startswith("Total number in stack") or line.startswith("Sort by top")): break
    m = on and re.match(r"^([\s+!:|]*?)(\d+)\s+(.*)$", line.rstrip("\n"))
    if m: rows.append((len(m.group(1)), int(m.group(2)), m.group(3)))
thread, by_img, by_thread, fns = None, collections.Counter(), collections.Counter(), collections.Counter()
for i, (depth, n, text) in enumerate(rows):
    if text.startswith("Thread_"):
        thread = re.sub(r"^Thread_\d+\s*:?\s*", "", text)[:60] or "unnamed"; continue
    leaf = i + 1 >= len(rows) or rows[i + 1][0] <= depth
    if not leaf or any(w in text for w in IDLE): continue
    img = re.search(r"\(in ([^)]+)\)", text)
    by_img[img.group(1) if img else "?"] += n
    by_thread[thread] += n
    fns[text.split("  (in")[0][:80]] += n
total = sum(by_img.values())
print(f"busy samples (ms): {total}")
print("by thread:"); [print(f"  {n:6d} {100*n/total:5.1f}%  {t}") for t, n in by_thread.most_common(6)]
print("by image:"); [print(f"  {n:6d} {100*n/total:5.1f}%  {t}") for t, n in by_img.most_common(12)]
print("top leaf functions:"); [print(f"  {n:6d}  {t}") for t, n in fns.most_common(10)]
