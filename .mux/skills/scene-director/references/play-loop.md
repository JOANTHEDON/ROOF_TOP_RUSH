# Verifying in Play, fast

A scene with an HTML-content document is only real in Play: the editor shows the native materials, not the
document's. Most of the time lost verifying such a scene is spent waiting (on one long session, 71 % of tool time
went into open-ended waits, a document that had not booted, and shaders compiling). The loop:

1. **Bounded waits only.** About 30 s for a boot; on timeout, change approach (bring the tab forward, restart
   Play), never wait open-ended.
2. **Start Play yourself**: `stop()` and `play()` as separate `run_code` calls, then ONE `take_screenshot`. The
   document boots only once the Play view renders. A capture that shows the editor camera means the Spline tab is
   hidden behind others: close the tabs you opened in front of it, then ask the user if it fails twice.
3. **A capture right after an edit can be mid-load** (materials compiling, meshes missing). Take a second one, or
   wait for the document's own "ready" line, before calling something broken.
4. **Never resend a whole document.** Fetch the live one with `get_html_content` into a file, compare it byte for
   byte with your local copy (`cmp`, never read it), and send minimal unique edits with `edit_html_content`. Each
   edit restarts the user's Play: batch them into one send and tell the user. A helper that sends an edit set for
   you is told "byte for byte, comments included", and the live copy is compared again after.
5. **Read numbers out of Play through a loopback listener.** The browser console is not visible over the MCP, and
   an HTML overlay does not appear in captures. Let the document report its boot, errors, material failures and
   frame times to a small server on 127.0.0.1 (a `fetch('http://127.0.0.1:8770/f?' + encodeURIComponent(line))`),
   and log `document.visibilityState` with the frame times: a hidden tab throttles to 60+ ms frames and voids the
   measurement. A minimal listener:

   ```python
   from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
   import urllib.parse
   class H(BaseHTTPRequestHandler):
       def do_GET(self):
           open('play.log', 'a').write(urllib.parse.unquote(self.path.partition('?')[2]) + '\n')
           self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers()
       def log_message(self, *a): pass
   ThreadingHTTPServer(('127.0.0.1', 8770), H).serve_forever()
   ```

   Clear the log before an edit, not after (a still-running old document writes into it), and read only the lines
   after the new document's first "script start".
6. **One run, many views.** A TEMP block in the document can move the camera through named views, freeze time and
   send each frame (the page's own canvas, as a data URL in a POST) to the listener: MCP captures are budgeted, these
   frames are not. Only the views the change needs; the camera that will see the effect is always one of them.
   Settings compiled into a shader (debug modes, variants) get a hook that rebuilds the materials with settings
   changed, so several variants cost one restart.
7. **Measure before fixing a visual bug.** Tint each candidate surface a loud colour, or draw contour lines of the
   value each shader computes, and compare in one frame. When two things must agree (a mesh and a shader, the
   editor and Play), compare their numbers. A fix aimed at an unmeasured cause is a guess: say so.
8. **Leave the user's Play as you found it.** Debug views, tints and TEMP blocks are announced before the edit and
   removed before the turn ends, and the listener is stopped too: one left running still served a lab script to
   whatever fetched it after its TEMP line was gone. `stop()` / `play()` do not reboot the document while the user
   has Play open; an edit reboots it only while the Play view renders.
9. **Several writers on one live document** (parallel sessions or agents; eight at once worked on a 200 to 400k
   character document with no lost edit):
   - Rebase on the live text right before each send: fetch it, find the local copy that equals it (size, then
     `cmp`), rebuild the edit set on it. Send exact-anchor edits only; a diff "insert" hunk with an empty old string
     corrupted a local copy.
   - Message the other writers before a send: it restarts Play and breaks their lab run (an autopilot, a frame-time
     pair). Agree who drives a test hook first.
   - Each writer has its own listener port and TEMP line, and removes both itself; leave another writer's alone.
   - Compare frame times only within one boot of one document: another writer's send between two boots confounded a
     pair.
