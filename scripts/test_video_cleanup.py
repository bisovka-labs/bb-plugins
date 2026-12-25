"""Run with python3 -B scripts/test_video_cleanup.py (requires ffmpeg and ffprobe)."""
import io
import os
import runpy
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'app-patches/video-cleanup/video-cleanup.py'
OLD = int(time.time()) - 8 * 86400


class VideoCleanup(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=ROOT)
        self.addCleanup(tmp.cleanup)
        self.data = Path(tmp.name)
        self.script = shutil.copy(SCRIPT, self.data)
        self.project = self.data / 'attachments/p'
        self.staged = self.data / 'thread-storage/t/Attachments'
        self.project.mkdir(parents=True)
        self.staged.mkdir(parents=True)
        self.db = sqlite3.connect(self.data / 'bb.db')
        self.addCleanup(self.db.close)
        self.db.execute('CREATE TABLE project_attachments '
                        '(project_id, stored_path, mime_type, ready_at, deletion_claimed_at, created_at)')

    def attach(self, name, *options, created=OLD):
        file = self.project / name
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono:d=0.1',
                        '-f', 'lavfi', '-i', 'color=s=16x16:d=0.1:r=1', '-c:v', 'mjpeg', '-threads', '1',
                        *options, str(file)], check=True)
        self.db.execute("INSERT INTO project_attachments VALUES ('p', ?, 'video/mp4', 1, NULL, ?)",
                        (name, created * 1000))
        copy = shutil.copy(file, self.staged)
        os.utime(copy, (created, created))
        return file, Path(copy)

    def cleanup(self, *args):
        self.db.commit()
        env = {'BB_DATA_DIR': str(self.data), 'HOME': str(self.data), 'PATH': os.environ['PATH']}
        with patch.dict(os.environ, env, clear=True), patch.object(sys, 'argv', [self.script, *args]):
            with redirect_stdout(io.StringIO()) as output:
                runpy.run_path(self.script, run_name='__main__')
        return output.getvalue()

    def test_only_old_video_in_both_locations(self):
        movie = self.attach('movie.mp4')
        self.db.execute("UPDATE project_attachments SET stored_path = './movie.mp4'")
        voice = self.attach('voice.mp4', '-vn')
        cover = self.attach('cover.mp4', '-disposition:v', 'attached_pic')
        fresh = self.attach('fresh.mp4', created=int(time.time()))
        preview = self.cleanup('--dry-run')
        self.assertTrue(all(path.exists() for path in movie))
        self.cleanup()
        self.assertEqual([p.name for p in (*movie, *voice, *cover, *fresh) if not p.exists()], ['movie.mp4'] * 2)
        self.assertEqual(preview.count('movie.mp4'), 2)
        self.assertEqual(preview.count('would delete'), 2)

    def test_no_guess_without_ffprobe(self):
        files = self.attach('voice.mp4', '-vn')
        with patch('shutil.which', return_value=None), patch('os.path.exists', return_value=False):
            with self.assertRaisesRegex(SystemExit, 'ffprobe'):
                self.cleanup()
        self.assertTrue(all(path.exists() for path in files))

    def test_invalid_retention_stops_cleanup(self):
        for days in ('-1', '30 days', 'nan'):
            with self.subTest(days=days):
                files = self.attach(days + '.mp4', created=int(time.time()) if days == '-1' else OLD)
                (self.data / 'video-cleanup.days').write_text(days)
                with self.assertRaisesRegex(SystemExit, 'video-cleanup.days'):
                    self.cleanup()
                self.assertEqual([path.exists() for path in files], [True, True])

    def test_links_do_not_authorize_deleting_their_targets(self):
        file, copy = self.attach('movie.mp4')
        target = file.rename(self.project / 'other.mp4')
        file.symlink_to(target)
        outside = self.staged.rename(self.data / 'other')
        self.staged.symlink_to(outside)
        self.cleanup()
        self.assertEqual([p.name for p in (target, outside / copy.name) if p.exists()], ['other.mp4', 'movie.mp4'])

    def test_project_id_cannot_redirect_cleanup(self):
        file, copy = self.attach('movie.mp4')
        outside = self.project.rename(self.data / 'other')
        self.db.execute("UPDATE project_attachments SET project_id = ?", (str(outside),))
        self.cleanup()
        self.assertTrue((outside / file.name).exists())
        self.assertFalse(copy.exists())

    def test_file_replaced_during_probe_survives(self):
        files = self.attach('movie.mp4')

        def probe(cmd, **kwargs):
            path = Path(cmd[-1])
            replacement = path.with_suffix('.next')
            replacement.write_text('replacement')
            replacement.replace(path)
            return subprocess.CompletedProcess(cmd, 0, 'video\n')

        with patch('subprocess.run', probe):
            self.cleanup()
        self.assertEqual([path.read_text() for path in files if path.exists()], ['replacement', 'replacement'])


if __name__ == '__main__':
    unittest.main()
