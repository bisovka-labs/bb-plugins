#!/usr/bin/env python3
"""Delete videos attached in bb once they are older than N days (default 7).
Two copies exist per video: the project attachment bb serves to the chat
(<data dir>/attachments/<project>/) and the copy staged for the agent
(<data dir>/thread-storage/<thread>/Attachments/). Both go. Only files with a
video stream are touched: browsers label voice recordings video/webm too.
bb's database row stays, so the chat shows the attachment as unavailable.
N is the first line of video-cleanup.days next to this script.
Run by the dev.bisovka.bb-video-cleanup LaunchAgent; --dry-run lists only."""
import math, os, shutil, sqlite3, stat, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.realpath(os.path.expanduser(os.environ.get('BB_DATA_DIR', '~/.bb')))
EXTS = ('.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.ogv', '.3gp')
DRY = '--dry-run' in sys.argv


def retention_days():
    try:
        with open(os.path.join(HERE, 'video-cleanup.days')) as config:
            days = float(config.readline())
    except FileNotFoundError:
        return 7.0
    except (OSError, ValueError) as error:
        sys.exit(f'Cannot read video-cleanup.days: {error}')
    if not math.isfinite(days) or days < 0:
        sys.exit('video-cleanup.days must be a finite non-negative number')
    return days


FFPROBE = shutil.which('ffprobe') or next(
    (p for p in ('/opt/homebrew/bin/ffprobe', '/usr/local/bin/ffprobe') if os.path.exists(p)), None)
if FFPROBE is None:
    sys.exit('Video cleanup requires ffprobe to distinguish videos from voice recordings')


def has_video(path):
    # Uppercase V excludes cover art on audio tracks.
    r = subprocess.run([FFPROBE, '-v', 'error', '-select_streams', 'V', '-show_entries',
                        'stream=codec_type', '-of', 'csv=p=0', path], capture_output=True, text=True)
    return r.returncode == 0 and 'video' in r.stdout


def remove_video(root, name, why, older_than=None):
    path = os.path.join(root, name)
    resolved = os.path.realpath(path)
    if not resolved.startswith(root + os.sep) or resolved != os.path.normpath(path):
        return 0
    try:
        info = os.lstat(path)
        if not stat.S_ISREG(info.st_mode) or (older_than is not None and info.st_mtime >= older_than):
            return 0
        if not has_video(path):
            return 0
        current = os.lstat(path)
        if not os.path.samestat(info, current) or info.st_ctime_ns != current.st_ctime_ns:
            return 0
        if not DRY:
            os.remove(path)
    except (FileNotFoundError, NotADirectoryError):
        return 0
    size = info.st_size
    print(f'{"would delete" if DRY else "deleted"} {path} ({size / 1048576:.1f} MB, {why})')
    return size


def entries(path):
    if path == os.path.realpath(path) and os.path.isdir(path):
        yield from os.listdir(path)


cutoff = time.time() - retention_days() * 86400
freed = 0

db = sqlite3.connect(f'file:{os.path.join(DATA, "bb.db")}?mode=ro', uri=True, timeout=30)
rows = db.execute("select project_id, stored_path from project_attachments "
                  "where mime_type like 'video/%' and ready_at is not null "
                  "and deletion_claimed_at is null and created_at < ?", (int(cutoff * 1000),)).fetchall()
db.close()
for project_id, stored_path in rows:
    if not project_id or project_id != os.path.basename(project_id):
        continue
    root = os.path.join(DATA, 'attachments', project_id)
    freed += remove_video(root, stored_path, 'attachment')

storage = os.path.join(DATA, 'thread-storage')
for thread in entries(storage):
    staged = os.path.join(storage, thread, 'Attachments')
    for name in entries(staged):
        if name.lower().endswith(EXTS):
            freed += remove_video(staged, name, 'agent copy', older_than=cutoff)

if freed:
    print(f'{time.strftime("%Y-%m-%d %H:%M")} freed {freed / 1048576:.1f} MB')
