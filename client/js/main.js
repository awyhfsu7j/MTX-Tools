(function() {
    'use strict';

    var MTX_VERSION = '2.5';
    var MTX_GITHUB_REPO = 'awyhfsu7j/MTX-Tools';
    var DISCORD_INVITE = 'https://discord.gg/qb4GN3myy6';
    var DISCORD_VERIFY_URL = 'https://mtx-verify.anesbananes69.workers.dev';
    var DISCORD_TOKEN_KEY = 'mtx_discord_token';

    (function initDiscordGate() {
        var gate = document.getElementById('discordGate');
        if (!gate) return;

        var storedToken = localStorage.getItem(DISCORD_TOKEN_KEY);

        if (storedToken && DISCORD_VERIFY_URL) {
            gate.querySelector('.dg-sub').textContent = 'Checking membership...';
            dgVerifyToken(storedToken, function(valid) {
                if (valid) {
                    gate.classList.add('hidden');
                } else {
                    localStorage.removeItem(DISCORD_TOKEN_KEY);
                    gate.querySelector('.dg-sub').textContent = 'Your membership could not be verified. Please re-verify.';
                }
            });
        } else if (storedToken) {
            gate.classList.add('hidden');
        }

        function dgSetHint(msg, isErr) {
            var el = document.getElementById('dgHint');
            if (el) {
                el.textContent = msg || '';
                el.style.color = isErr ? '#fca5a5' : '';
            }
        }

        addClick('dgJoinBtn', function() {
            try { require('child_process').exec('start "" "' + DISCORD_INVITE + '"'); }
            catch(e) { window.open(DISCORD_INVITE); }
        });

        addClick('dgVerifyBtn', function() {
            if (!DISCORD_VERIFY_URL) {
                dgSetHint('Verification server not configured', true);
                return;
            }
            dgStartOAuth();
        });

        addClick('dgTokenSubmit', function() {
            var token = document.getElementById('dgTokenInput').value.trim();
            if (!token) return;
            if (!DISCORD_VERIFY_URL) {
                dgSetHint('Verification server not configured', true);
                return;
            }
            dgSetHint('Verifying...');
            dgVerifyToken(token, function(valid) {
                if (valid) {
                    localStorage.setItem(DISCORD_TOKEN_KEY, token);
                    gate.classList.add('hidden');
                } else {
                    dgSetHint('Invalid token or not a server member', true);
                }
            });
        });

        function dgStartOAuth() {
            var nodeHttpMod;
            try { nodeHttpMod = require('http'); } catch(e) { dgSetHint('Node.js not available', true); return; }

            dgSetHint('Opening Discord login...');

            var oauthServer = nodeHttpMod.createServer(function(req, res) {
                var parsed = nodeUrl.parse(req.url, true);
                if (parsed.pathname === '/discord-verified') {
                    var token = parsed.query.token;
                    res.writeHead(200, { 'Content-Type': 'text/html' });
                    res.end('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="background:#080712;color:#57F287;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><h2>Verified! Return to After Effects.</h2></body></html>');
                    try { oauthServer.close(); } catch(e) {}
                    if (token) {
                        dgVerifyToken(token, function(valid) {
                            if (valid) {
                                localStorage.setItem(DISCORD_TOKEN_KEY, token);
                                gate.classList.add('hidden');
                            } else {
                                dgSetHint('Verification failed — not a server member', true);
                            }
                        });
                    }
                } else {
                    res.writeHead(404);
                    res.end();
                }
            });

            oauthServer.listen(0, '127.0.0.1', function() {
                var port = oauthServer.address().port;
                var authUrl = DISCORD_VERIFY_URL + '/auth?port=' + port;
                try { require('child_process').exec('start "" "' + authUrl + '"'); }
                catch(e) { window.open(authUrl); }
                dgSetHint('Waiting for Discord authorization...');
            });

            setTimeout(function() { try { oauthServer.close(); } catch(e) {} }, 300000);
        }

        function dgVerifyToken(token, cb) {
            if (!DISCORD_VERIFY_URL) { cb(true); return; }
            var mod;
            try {
                var parsed = nodeUrl.parse(DISCORD_VERIFY_URL + '/verify?token=' + encodeURIComponent(token));
                mod = parsed.protocol === 'https:' ? nodeHttps : nodeHttp;
            } catch(e) { cb(true); return; }

            mod.get({
                hostname: nodeUrl.parse(DISCORD_VERIFY_URL).hostname,
                path: '/verify?token=' + encodeURIComponent(token),
                headers: { 'User-Agent': 'MTX-Tools' }
            }, function(res) {
                var data = '';
                res.on('data', function(c) { data += c; });
                res.on('end', function() {
                    try { cb(JSON.parse(data).valid === true); }
                    catch(e) { cb(false); }
                });
            }).on('error', function() { cb(true); });
        }
    })();

    var csInterface = new CSInterface();

    var nodeHttps, nodeHttp, nodeFs, nodePath, nodeOs, nodeUrl, nodeChildProcess;
    try {
        nodeHttps = require('https');
        nodeHttp  = require('http');
        nodeFs    = require('fs');
        nodePath  = require('path');
        nodeOs    = require('os');
        nodeUrl   = require('url');
        nodeChildProcess = require('child_process');
    } catch(e) {}

    function addClick(id, callback) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('click', callback);
    }

    function activateTab(tabName) {
        document.querySelectorAll('.tab').forEach(function(t) { t.classList.remove('active'); });
        document.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active'); });
        var targetTab = document.querySelector('.tab[data-tab="' + tabName + '"]');
        var targetContent = document.getElementById(tabName + '-tab');
        if (targetTab) targetTab.classList.add('active');
        if (targetContent) targetContent.classList.add('active');
    }

    document.querySelectorAll('.tab').forEach(function(tab) {
        tab.addEventListener('click', function() {
            activateTab(tab.dataset.tab);
        });
    });

    function run(script) {
        csInterface.evalScript(script, function(result) {
            try {
                var res = JSON.parse(result);
                if (res.success) addLog(res.message, 'success');
                else addLog(res.message, 'error');
            } catch (e) {
                addLog('Error: ' + e, 'error');
            }
        });
    }

    var toastTimer = null;
    function addLog(msg, type) {
        var toast = document.getElementById('toast');
        if (!toast) return;
        toast.textContent = msg;
        toast.className = 'toast show ' + type;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function() {
            toast.classList.remove('show');
        }, 3000);
    }

    addClick('anchorTL', function() { run('setAnchorPoint("TL")'); });
    addClick('anchorTC', function() { run('setAnchorPoint("TC")'); });
    addClick('anchorTR', function() { run('setAnchorPoint("TR")'); });
    addClick('anchorML', function() { run('setAnchorPoint("ML")'); });
    addClick('anchorMC', function() { run('setAnchorPoint("MC")'); });
    addClick('anchorMR', function() { run('setAnchorPoint("MR")'); });
    addClick('anchorBL', function() { run('setAnchorPoint("BL")'); });
    addClick('anchorBC', function() { run('setAnchorPoint("BC")'); });
    addClick('anchorBR', function() { run('setAnchorPoint("BR")'); });

    addClick('preCompSepBtn', function() { run('preCompSeparate()'); });
    addClick('preCompAllBtn', function() { run('preCompTogether()'); });
    addClick('fitToCompBtn',  function() { run('fitToComp()'); });

    addClick('nullBtn',  function() { run('createNull()'); });
    addClick('solidBtn', function() { run('createSolid()'); });
    addClick('adjBtn',   function() { run('createAdjustment()'); });
    addClick('camBtn',   function() { run('createCamera()'); });
    addClick('shapeBtn', function() { run('createShape()'); });
    addClick('textBtn',  function() { run('createText()'); });

    var FX_STORAGE_KEY = 'mtx_custom_effects';

    function loadCustomEffects() {
        try {
            var raw = JSON.parse(localStorage.getItem(FX_STORAGE_KEY)) || [];
            for (var i = 0; i < raw.length; i++) {
                if (typeof raw[i] === 'string') {
                    raw[i] = { display: raw[i], match: raw[i] };
                }
            }
            return raw;
        } catch(e) { return []; }
    }

    function saveCustomEffects(list) {
        localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(list));
    }

    function renderCustomEffects() {
        var container = document.getElementById('fxList');
        if (!container) return;
        container.innerHTML = '';
        var effects = loadCustomEffects();
        for (var i = 0; i < effects.length; i++) {
            (function(fx, idx) {
                var item = document.createElement('div');
                item.className = 'fx-item';
                item.title = fx.path ? fx.display + ' (preset)' : fx.match;

                var name = document.createElement('span');
                name.className = 'fx-item-name';
                name.textContent = fx.display;

                var del = document.createElement('button');
                del.className = 'fx-del';
                del.textContent = '\u00D7';
                del.title = 'Remove';
                del.addEventListener('click', function(e) {
                    e.stopPropagation();
                    var list = loadCustomEffects();
                    list.splice(idx, 1);
                    saveCustomEffects(list);
                    renderCustomEffects();
                });

                item.addEventListener('click', function() {
                    if (fx.path) {
                        var ep = fx.path.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                        run("applyPresetFile('" + ep + "')");
                    } else {
                        var ed = fx.display.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                        var em = fx.match.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                        run("addFX('" + ed + "', '" + em + "')");
                    }
                });

                if (fx.path) {
                    var badge = document.createElement('span');
                    badge.className = 'fx-preset-badge';
                    badge.textContent = 'P';
                    item.appendChild(badge);
                }

                item.appendChild(name);
                item.appendChild(del);
                container.appendChild(item);
            })(effects[i], i);
        }
    }

    function addCustomEffect(display, match) {
        var d = display.replace(/^\s+|\s+$/g, '');
        if (!d) return;
        var m = (match || d).replace(/^\s+|\s+$/g, '');
        var list = loadCustomEffects();
        for (var i = 0; i < list.length; i++) {
            if (list[i].match && list[i].match.toLowerCase() === m.toLowerCase()) return;
        }
        list.push({ display: d, match: m });
        saveCustomEffects(list);
        renderCustomEffects();
    }

    function addPreset(filePath) {
        var name = filePath.replace(/^.*[\\\/]/, '').replace(/\.\w+$/, '');
        if (!name) return;
        var list = loadCustomEffects();
        for (var i = 0; i < list.length; i++) {
            if (list[i].path && list[i].path === filePath) return;
        }
        list.push({ display: name, match: null, path: filePath });
        saveCustomEffects(list);
        renderCustomEffects();
    }

    addClick('fxAddBtn', function() {
        var name = prompt('Effect name (e.g. Twitch, S_Shake, Gaussian Blur):');
        if (name) addCustomEffect(name);
    });

    addClick('fxGrabBtn', function() {
        csInterface.evalScript('getLayerEffectNames()', function(result) {
            try {
                var res = JSON.parse(result);
                if (!res.success) { addLog(res.message, 'error'); return; }
                var added = 0;
                for (var i = 0; i < res.effects.length; i++) {
                    var before = loadCustomEffects().length;
                    addCustomEffect(res.effects[i].display, res.effects[i].match);
                    if (loadCustomEffects().length > before) added++;
                }
                addLog(added > 0 ? 'Grabbed ' + added + ' effect' + (added > 1 ? 's' : '') : 'Effects already saved', 'success');
            } catch(e) {
                addLog('Could not read effects', 'error');
            }
        });
    });

    renderCustomEffects();

    addClick('fullCubeBtn',    function() { run('createCube("full")'); });
    addClick('halfUpBtn',      function() { run('createCube("halfVertUp")'); });
    addClick('halfDownBtn',    function() { run('createCube("halfVertDown")'); });
    addClick('halfLeftBtn',    function() { run('createCube("halfHorzLeft")'); });
    addClick('halfRightBtn',   function() { run('createCube("halfHorzRight")'); });
    addClick('splitCubeBtn',   function() { run('createSplit()'); });
    addClick('crystalCubeBtn', function() { run('createCrystal()'); });
    addClick('crystal2CubeBtn',function() { run('createCrystal2()'); });
    addClick('crystal3CubeBtn',function() { run('createCrystal3()'); });
    addClick('crystal4CubeBtn',function() { run('createCrystal4()'); });
    addClick('eightCubeBtn',   function() { run('create8Cube()'); });
    addClick('jawsCubeBtn',    function() { run('createJawsCube()'); });
    addClick('fourCubeBtn',    function() { run('create4Cube()'); });
    addClick('pyramidBtn',     function() { run('createPyramid()'); });
    addClick('scaleToCompBtn', function() { run('scaleToCompSize()'); });
    addClick('centerAnchorBtn',function() { run('centerAnchorOnHalfCube()'); });

    function getSettings() {
        return {
            suffix: document.getElementById('suffix').value || '_unlinked',
            autoRename: document.getElementById('autoRename').checked
        };
    }

    addClick('unlinkBtn', function() {
        var s = getSettings();
        run("unlinkSelectedPrecomp('" + s.suffix + "', " + s.autoRename + ")");
    });

    addClick('unlinkAllBtn', function() {
        var s = getSettings();
        run("unlinkAllSelected('" + s.suffix + "', " + s.autoRename + ")");
    });

    var scClientId = null;

    var SAVE_PATH_KEY = 'mtx_music_save_path';

    function getSavePath() {
        return localStorage.getItem(SAVE_PATH_KEY) || '';
    }

    function setSavePath(p) {
        localStorage.setItem(SAVE_PATH_KEY, p);
        updatePathDisplay();
    }

    function updatePathDisplay() {
        var el = document.getElementById('scPathDisplay');
        if (!el) return;
        var p = getSavePath();
        if (p) {
            el.textContent = p;
            el.title = p;
            el.style.color = '';
        } else {
            el.textContent = 'No folder set';
            el.title = '';
            el.style.color = '';
        }
    }

    function openFolderDialog(title, currentPath) {
        var cp;
        try { cp = require('child_process'); } catch(e) { return ''; }

        var safeTitle = (title || 'Choose folder').replace(/"/g, "'");

        var cs = [
            'using System; using System.Runtime.InteropServices;',
            '[ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")] class FOD {}',
            '[ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
            'interface IShellItem {',
            '  void BindToHandler(IntPtr a,ref Guid b,ref Guid c,out IntPtr d);',
            '  void GetParent(out IShellItem a);',
            '  void GetDisplayName(uint a,[MarshalAs(UnmanagedType.LPWStr)] out string b);',
            '  void GetAttributes(uint a,out uint b);',
            '  void Compare(IShellItem a,uint b,out int c);',
            '}',
            '[ComImport, Guid("d57c7288-d4ad-4768-be02-9d969532d960"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
            'interface IFOD {',
            '  [PreserveSig] int Show(IntPtr a);',
            '  void SetFileTypes(uint a,IntPtr b);',
            '  void SetFileTypeIndex(uint a);',
            '  void GetFileTypeIndex(out uint a);',
            '  void Advise(IntPtr a,out uint b);',
            '  void Unadvise(uint a);',
            '  void SetOptions(uint a);',
            '  void GetOptions(out uint a);',
            '  void SetDefaultFolder(IShellItem a);',
            '  void SetFolder(IShellItem a);',
            '  void GetFolder(out IShellItem a);',
            '  void GetCurrentSelection(out IShellItem a);',
            '  void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string a);',
            '  void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string a);',
            '  void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string a);',
            '  void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string a);',
            '  void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string a);',
            '  void GetResult(out IShellItem a);',
            '  void AddPlace(IShellItem a,int b);',
            '  void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string a);',
            '  void Close(int a);',
            '  void SetClientGuid(ref Guid a);',
            '  void ClearClientData();',
            '  void SetFilter(IntPtr a);',
            '  void GetResults(out IntPtr a);',
            '  void GetSelectedItems(out IntPtr a);',
            '}',
            'public class FP {',
            '  [DllImport("shell32.dll",CharSet=CharSet.Unicode)]',
            '  static extern int SHCreateItemFromParsingName(string a,IntPtr b,ref Guid c,out IShellItem d);',
            '  public static string Pick(string sp, string title) {',
            '    var d=(IFOD)new FOD();',
            '    uint o; d.GetOptions(out o); d.SetOptions(o|0x20);',
            '    d.SetTitle(title);',
            '    if(!string.IsNullOrEmpty(sp)){try{',
            '      Guid r=new Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE");',
            '      IShellItem si;',
            '      if(SHCreateItemFromParsingName(sp,IntPtr.Zero,ref r,out si)==0) d.SetFolder(si);',
            '    }catch{}}',
            '    if(d.Show(IntPtr.Zero)==0){',
            '      IShellItem i; d.GetResult(out i);',
            '      string p; i.GetDisplayName(0x80058000u,out p); return p;',
            '    } return "";',
            '  }',
            '}'
        ].join('\r\n');

        var ps = "Add-Type -TypeDefinition @'\r\n" + cs + "\r\n'@\r\n" +
            "[FP]::Pick('" + (currentPath || '').replace(/'/g, "''") + "', '" + safeTitle.replace(/'/g, "''") + "')\r\n";

        var tmpFile = nodePath.join(nodeOs.tmpdir(), 'mtx_fpick.ps1');
        nodeFs.writeFileSync(tmpFile, ps, 'utf8');

        var result = '';
        try {
            result = cp.execFileSync('powershell.exe', [
                '-ExecutionPolicy', 'Bypass', '-NoProfile', '-File', tmpFile
            ], { encoding: 'utf8', timeout: 120000, windowsHide: true }).trim();
        } catch(e) {
            if (window.cep && window.cep.fs && window.cep.fs.showOpenDialog) {
                var res = window.cep.fs.showOpenDialog(false, true, safeTitle, currentPath || '');
                if (res && res.data && res.data.length > 0) result = res.data[0];
            }
        }

        try { nodeFs.unlinkSync(tmpFile); } catch(e) {}
        return result;
    }

    function pickFolder() {
        var result = openFolderDialog('Choose music folder', getSavePath());
        if (result) setSavePath(result);
    }

    updatePathDisplay();

    addClick('scPickFolderBtn', pickFolder);

    function updateMusicSliderLabel(id, value) {
        var el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    var speedSlider = document.getElementById('speedSlider');
    var volumeSlider = document.getElementById('volumeSlider');

    if (speedSlider) {
        speedSlider.addEventListener('input', function() {
            updateMusicSliderLabel('speedValue', speedSlider.value + 'x');
        });
    }
    if (volumeSlider) {
        volumeSlider.addEventListener('input', function() {
            updateMusicSliderLabel('volumeValue', volumeSlider.value + ' dB');
        });
    }

    addClick('toggleFxPanelBtn', function() {
        var panel = document.getElementById('fxPanel');
        if (panel) panel.style.display = panel.style.display === 'none' ? '' : 'none';
    });

    addClick('applyFxBtn', function() {
        var speed = parseFloat(document.getElementById('speedSlider').value);
        var volume = parseInt(document.getElementById('volumeSlider').value, 10);
        run('applyMusicEffects(' + speed + ', ' + volume + ')');
    });

    function httpGet(url, opts, cb) {
        if (typeof opts === 'function') { cb = opts; opts = {}; }
        if (!nodeHttps) { cb(new Error('Node.js not available')); return; }

        var parsed = nodeUrl.parse(url);
        var mod = parsed.protocol === 'https:' ? nodeHttps : nodeHttp;
        var reqOpts = {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': '*/*'
            }
        };

        mod.get(reqOpts, function(res) {
            if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303) {
                httpGet(res.headers.location, opts, cb);
                return;
            }
            if (res.statusCode !== 200) {
                cb(new Error('HTTP ' + res.statusCode));
                return;
            }
            var chunks = [];
            res.on('data', function(chunk) { chunks.push(chunk); });
            res.on('end', function() {
                var buf = Buffer.concat(chunks);
                cb(null, opts.binary ? buf : buf.toString('utf8'));
            });
        }).on('error', function(e) { cb(e); });
    }

    function ensureDir(dir) {
        if (nodeFs.existsSync(dir)) return;
        var parent = nodePath.dirname(dir);
        if (parent !== dir) ensureDir(parent);
        try { nodeFs.mkdirSync(dir); } catch(e) {}
    }

    function resolveClientId(cb) {
        if (scClientId) { cb(scClientId); return; }

        httpGet('https://soundcloud.com', function(err, html) {
            if (err) { cb(null); return; }

            var scripts = html.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^\s"']+\.js/g);
            if (!scripts || scripts.length === 0) { cb(null); return; }

            var idx = scripts.length - 1;
            (function tryNext() {
                if (idx < 0) { cb(null); return; }
                httpGet(scripts[idx], function(err2, js) {
                    if (err2) { idx--; tryNext(); return; }
                    var m = js.match(/client_id[:=]["']([a-zA-Z0-9]{20,})["']/);
                    if (m) {
                        scClientId = m[1];
                        cb(scClientId);
                    } else {
                        idx--;
                        tryNext();
                    }
                });
            })();
        });
    }

    function searchSoundCloud(query, cb) {
        resolveClientId(function(clientId) {
            if (!clientId) { cb(new Error('Could not connect to SoundCloud')); return; }

            var url = 'https://api-v2.soundcloud.com/search/tracks?q=' +
                encodeURIComponent(query) + '&client_id=' + clientId +
                '&limit=15&offset=0';

            httpGet(url, function(err, body) {
                if (err) { cb(err); return; }
                try {
                    var data = JSON.parse(body);
                    cb(null, data.collection || []);
                } catch(e) { cb(e); }
            });
        });
    }

    function downloadTrack(track, cb) {
        resolveClientId(function(clientId) {
            if (!clientId) { cb(new Error('No client ID')); return; }

            var transcodings = (track.media && track.media.transcodings) || [];

            var hls = null;
            var progressive = null;
            for (var i = 0; i < transcodings.length; i++) {
                var t = transcodings[i];
                if (!t.format) continue;
                if (t.format.protocol === 'hls' && t.format.mime_type === 'audio/mpeg') hls = t;
                if (t.format.protocol === 'progressive') progressive = t;
            }

            var chosen = hls || progressive;
            if (!chosen) { cb(new Error('Track not downloadable')); return; }

            httpGet(chosen.url + '?client_id=' + clientId, function(err, body) {
                if (err) { cb(err); return; }
                try {
                    var streamUrl = JSON.parse(body).url;

                    var savedPath = getSavePath();
                    var musicDir = savedPath || nodePath.join(nodeOs.tmpdir(), 'MTX_Music');
                    ensureDir(musicDir);
                    var safeName = track.title.replace(/[<>:"/\\|?*]/g, '_').substring(0, 100);
                    var filePath = nodePath.join(musicDir, safeName + '.mp3');

                    if (chosen === hls) {
                        downloadHLS(streamUrl, filePath, cb);
                    } else {
                        httpGet(streamUrl, { binary: true }, function(err2, buf) {
                            if (err2) { cb(err2); return; }
                            nodeFs.writeFileSync(filePath, buf);
                            cb(null, filePath);
                        });
                    }
                } catch(e) { cb(e); }
            });
        });
    }

    function downloadHLS(m3u8Url, filePath, cb) {
        httpGet(m3u8Url, function(err, playlist) {
            if (err) { cb(err); return; }

            var lines = playlist.split('\n');
            var segments = [];
            for (var i = 0; i < lines.length; i++) {
                var line = lines[i].trim();
                if (line && line.charAt(0) !== '#') segments.push(line);
            }

            if (segments.length === 0) { cb(new Error('No audio segments')); return; }

            var buffers = [];
            var idx = 0;

            (function nextSeg() {
                if (idx >= segments.length) {
                    nodeFs.writeFileSync(filePath, Buffer.concat(buffers));
                    cb(null, filePath);
                    return;
                }
                httpGet(segments[idx], { binary: true }, function(err2, buf) {
                    if (err2) { cb(err2); return; }
                    buffers.push(buf);
                    idx++;
                    nextSeg();
                });
            })();
        });
    }

    function fmtDur(ms) {
        var s = Math.floor(ms / 1000);
        var m = Math.floor(s / 60);
        s = s % 60;
        return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function renderResults(tracks) {
        var container = document.getElementById('scResults');
        if (!container) return;

        if (!tracks || tracks.length === 0) {
            container.innerHTML = '<div class="sc-empty">No results found</div>';
            return;
        }

        container.innerHTML = '';

        for (var i = 0; i < tracks.length; i++) {
            (function(track) {
                var el = document.createElement('div');
                el.className = 'sc-track';

                var info = document.createElement('div');
                info.className = 'sc-track-info';

                var title = document.createElement('div');
                title.className = 'sc-track-title';
                title.textContent = track.title;

                var isSnipped = track.snipped === true;

                var meta = document.createElement('div');
                meta.className = 'sc-track-meta';
                meta.textContent = (track.user ? track.user.username : 'Unknown') +
                    ' \u00B7 ' + fmtDur(track.duration || 0) +
                    (isSnipped ? ' \u00B7 30s preview' : '');

                info.appendChild(title);
                info.appendChild(meta);

                if (isSnipped) {
                    el.classList.add('sc-snipped');
                }

                var btn = document.createElement('button');
                btn.className = 'btn sc-import-btn';
                btn.textContent = isSnipped ? '30s' : 'Import';

                var transcodings = (track.media && track.media.transcodings) || [];
                var hasStream = false;
                for (var j = 0; j < transcodings.length; j++) {
                    var fmt = transcodings[j].format;
                    if (fmt && (fmt.protocol === 'progressive' ||
                        (fmt.protocol === 'hls' && fmt.mime_type === 'audio/mpeg'))) {
                        hasStream = true;
                        break;
                    }
                }

                if (!hasStream) {
                    btn.textContent = 'N/A';
                    btn.classList.add('downloading');
                } else {
                    btn.addEventListener('click', function() {
                        btn.textContent = '...';
                        btn.classList.add('downloading');
                        setStatus('Downloading: ' + track.title);

                        downloadTrack(track, function(err, filePath) {
                            if (err) {
                                btn.textContent = 'Err';
                                btn.classList.remove('downloading');
                                setStatus(err.message, true);
                                setTimeout(function() {
                                    btn.textContent = 'Import';
                                    btn.classList.remove('downloading');
                                }, 2000);
                                return;
                            }

                            setStatus('Importing...');
                            var escaped = filePath.replace(/\\/g, '\\\\');
                            csInterface.evalScript('importAudioFile("' + escaped + '")', function(result) {
                                try {
                                    var res = JSON.parse(result);
                                    if (res.success) {
                                        btn.textContent = 'Done';
                                        setStatus(res.message);
                                        addLog(res.message, 'success');
                                    } else {
                                        btn.textContent = 'Err';
                                        setStatus(res.message, true);
                                        addLog(res.message, 'error');
                                    }
                                } catch(e) {
                                    btn.textContent = 'Err';
                                    setStatus('Import failed', true);
                                }
                                setTimeout(function() {
                                    btn.textContent = 'Import';
                                    btn.classList.remove('downloading');
                                }, 2000);
                            });
                        });
                    });
                }

                el.appendChild(info);
                el.appendChild(btn);
                container.appendChild(el);
            })(tracks[i]);
        }
    }

    function setStatus(msg, isErr) {
        var el = document.getElementById('scStatus');
        if (!el) return;
        el.textContent = msg || '';
        el.className = 'sc-status' + (isErr ? ' err' : '');
    }

    function doSearch() {
        var input = document.getElementById('scSearch');
        var query = input ? input.value.trim() : '';
        if (!query) return;

        var container = document.getElementById('scResults');
        if (container) container.innerHTML = '<div class="sc-empty">Searching...</div>';
        setStatus('');

        searchSoundCloud(query, function(err, tracks) {
            if (err) {
                if (container) container.innerHTML = '<div class="sc-empty">Search failed</div>';
                setStatus(err.message, true);
                return;
            }
            renderResults(tracks);
            setStatus(tracks.length + ' result' + (tracks.length !== 1 ? 's' : ''));
        });
    }

    addClick('scSearchBtn', doSearch);

    var scSearchInput = document.getElementById('scSearch');
    if (scSearchInput) {
        scSearchInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') doSearch();
        });
    }

    // --- TikTok Downloader ---

    var TT_SAVE_PATH_KEY = 'mtx_tiktok_save_path';

    function getTTSavePath() {
        return localStorage.getItem(TT_SAVE_PATH_KEY) || '';
    }

    function setTTSavePath(p) {
        localStorage.setItem(TT_SAVE_PATH_KEY, p);
        updateTTPathDisplay();
    }

    function updateTTPathDisplay() {
        var el = document.getElementById('ttPathDisplay');
        if (!el) return;
        var p = getTTSavePath();
        if (p) {
            el.textContent = p;
            el.title = p;
            el.style.color = '';
        } else {
            el.textContent = 'No folder set';
            el.title = '';
            el.style.color = '';
        }
    }

    updateTTPathDisplay();

    addClick('ttPickFolderBtn', function() {
        var result = openFolderDialog('Choose download folder', getTTSavePath());
        if (result) setTTSavePath(result);
    });

    function setTTStatus(msg, isErr) {
        var el = document.getElementById('ttStatus');
        if (!el) return;
        el.textContent = msg || '';
        el.className = 'sc-status' + (isErr ? ' err' : '');
    }

    function downloadFile(url, destPath, onProgress, cb) {
        if (!nodeHttps) { cb(new Error('Node.js not available')); return; }

        var parsed = nodeUrl.parse(url);
        var mod = parsed.protocol === 'https:' ? nodeHttps : nodeHttp;
        var reqOpts = {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': '*/*'
            }
        };

        mod.get(reqOpts, function(res) {
            if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303) {
                downloadFile(res.headers.location, destPath, onProgress, cb);
                return;
            }
            if (res.statusCode !== 200) {
                cb(new Error('HTTP ' + res.statusCode));
                return;
            }

            var totalBytes = parseInt(res.headers['content-length'], 10) || 0;
            var downloaded = 0;
            var stream = nodeFs.createWriteStream(destPath);

            res.on('data', function(chunk) {
                downloaded += chunk.length;
                if (totalBytes && onProgress) {
                    onProgress(Math.round(downloaded / totalBytes * 100));
                }
            });

            res.pipe(stream);
            stream.on('finish', function() { stream.close(); });
            stream.on('close', function() { cb(null); });
            stream.on('error', function(e) { cb(e); });
        }).on('error', function(e) { cb(e); });
    }

    function createTTDownloadBtn(label, url, data, quality) {
        var btn = document.createElement('button');
        btn.className = 'btn tt-dl-btn' + (label === 'HD' ? ' primary' : '');
        btn.textContent = label;

        btn.addEventListener('click', function() {
            var savePath = getTTSavePath();
            if (!savePath) {
                setTTStatus('Set a save folder first', true);
                return;
            }

            ensureDir(savePath);

            var safeName = (data.author ? data.author.unique_id + '_' : '') +
                (data.title || 'tiktok').replace(/[<>:"/\\|?*\n\r]/g, '_').substring(0, 80);
            var ext = quality === 'audio' ? '.mp3' : '.mp4';
            var filePath = nodePath.join(savePath, safeName + '_' + quality + ext);

            btn.textContent = '0%';
            btn.classList.add('downloading');
            setTTStatus('Downloading ' + label + '...');

            downloadFile(url, filePath, function(pct) {
                btn.textContent = pct + '%';
            }, function(err) {
                if (err) {
                    btn.textContent = 'Err';
                    btn.classList.remove('downloading');
                    setTTStatus('Download failed: ' + err.message, true);
                    setTimeout(function() {
                        btn.textContent = label;
                        btn.classList.remove('downloading');
                    }, 2000);
                    return;
                }

                setTTStatus('Importing...');
                var escaped = filePath.replace(/\\/g, '\\\\');
                csInterface.evalScript('importAudioFile("' + escaped + '")', function(result) {
                    try {
                        var res = JSON.parse(result);
                        if (res.success) {
                            btn.textContent = 'Done';
                            setTTStatus(res.message);
                            addLog(res.message, 'success');
                        } else {
                            btn.textContent = 'Err';
                            setTTStatus(res.message, true);
                            addLog(res.message, 'error');
                        }
                    } catch(e) {
                        btn.textContent = 'Err';
                        setTTStatus('Import failed', true);
                    }
                    setTimeout(function() {
                        btn.textContent = label;
                        btn.classList.remove('downloading');
                    }, 2000);
                });
            });
        });

        return btn;
    }

    function renderTTResult(data) {
        var container = document.getElementById('ttResults');
        if (!container) return;
        container.innerHTML = '';

        var card = document.createElement('div');
        card.className = 'tt-card';

        var top = document.createElement('div');
        top.className = 'tt-card-top';

        if (data.cover) {
            var thumb = document.createElement('img');
            thumb.className = 'tt-thumb';
            thumb.src = data.cover;
            top.appendChild(thumb);
        }

        var info = document.createElement('div');
        info.className = 'tt-info';

        var title = document.createElement('div');
        title.className = 'tt-title';
        title.textContent = data.title || 'Untitled';

        var meta = document.createElement('div');
        meta.className = 'tt-meta';
        var authorName = data.author ? '@' + data.author.unique_id : '';
        var duration = data.duration ? fmtDur(data.duration * 1000) : '';
        meta.textContent = [authorName, duration].filter(Boolean).join(' · ');

        info.appendChild(title);
        info.appendChild(meta);
        top.appendChild(info);
        card.appendChild(top);

        var actions = document.createElement('div');
        actions.className = 'tt-actions';

        if (data.hdplay) {
            actions.appendChild(createTTDownloadBtn('HD', data.hdplay, data, 'hd'));
        }
        if (data.play) {
            actions.appendChild(createTTDownloadBtn('SD', data.play, data, 'sd'));
        }
        if (data.music) {
            actions.appendChild(createTTDownloadBtn('MP3', data.music, data, 'audio'));
        }

        card.appendChild(actions);
        container.appendChild(card);
    }

    function fetchTikTok(url) {
        if (!url) return;
        var container = document.getElementById('ttResults');
        if (container) container.innerHTML = '<div class="sc-empty">Fetching video...</div>';
        setTTStatus('');

        var apiUrl = 'https://www.tikwm.com/api/?url=' + encodeURIComponent(url) + '&hd=1';

        httpGet(apiUrl, function(err, body) {
            if (err) {
                if (container) container.innerHTML = '<div class="sc-empty">Failed to fetch video</div>';
                setTTStatus(err.message, true);
                return;
            }
            try {
                var data = JSON.parse(body);
                if (data.code !== 0 || !data.data) {
                    if (container) container.innerHTML = '<div class="sc-empty">Video not found</div>';
                    setTTStatus(data.msg || 'Invalid response', true);
                    return;
                }
                renderTTResult(data.data);
                setTTStatus('Ready to download');
            } catch(e) {
                if (container) container.innerHTML = '<div class="sc-empty">Failed to parse response</div>';
                setTTStatus(e.message, true);
            }
        });
    }

    addClick('ttFetchBtn', function() {
        var input = document.getElementById('ttUrl');
        var url = input ? input.value.trim() : '';
        if (url) fetchTikTok(url);
    });

    var ttUrlInput = document.getElementById('ttUrl');
    if (ttUrlInput) {
        ttUrlInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') {
                var url = ttUrlInput.value.trim();
                if (url) fetchTikTok(url);
            }
        });
    }

    // --- Auto Update ---

    var versionLabel = document.getElementById('versionLabel');
    if (versionLabel) versionLabel.textContent = 'v' + MTX_VERSION;

    function compareVersions(a, b) {
        var pa = a.replace(/^v/i, '').split('.').map(Number);
        var pb = b.replace(/^v/i, '').split('.').map(Number);
        for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
            var na = pa[i] || 0;
            var nb = pb[i] || 0;
            if (na !== nb) return na - nb;
        }
        return 0;
    }

    var latestRelease = null;
    var allReleases = null;

    var versionWrap = document.getElementById('versionWrap');
    var versionDropdown = document.getElementById('versionDropdown');

    if (versionWrap && versionDropdown) {
        versionWrap.addEventListener('click', function(e) {
            e.stopPropagation();
            if (versionDropdown.classList.contains('open')) {
                versionDropdown.classList.remove('open');
            } else {
                versionDropdown.classList.add('open');
                if (!allReleases) fetchAllReleases();
            }
        });

        document.addEventListener('click', function() {
            versionDropdown.classList.remove('open');
        });

        versionDropdown.addEventListener('click', function(e) {
            e.stopPropagation();
        });
    }

    function fetchAllReleases() {
        if (!nodeHttps || MTX_GITHUB_REPO.indexOf('OWNER') !== -1) return;

        versionDropdown.innerHTML = '<div class="version-loading">Loading...</div>';

        httpGet('https://api.github.com/repos/' + MTX_GITHUB_REPO + '/releases', function(err, body) {
            if (err) {
                versionDropdown.innerHTML = '<div class="version-loading">Failed to load</div>';
                return;
            }
            try {
                var releases = JSON.parse(body);
                if (!releases || !releases.length) {
                    versionDropdown.innerHTML = '<div class="version-loading">No releases</div>';
                    return;
                }
                allReleases = releases;
                renderVersionDropdown(releases);
            } catch(e) {
                versionDropdown.innerHTML = '<div class="version-loading">Error</div>';
            }
        });
    }

    function renderVersionDropdown(releases) {
        versionDropdown.innerHTML = '';
        for (var i = 0; i < releases.length; i++) {
            (function(rel, idx) {
                var ver = rel.tag_name.replace(/^v/i, '');
                var asset = null;
                if (rel.assets) {
                    for (var j = 0; j < rel.assets.length; j++) {
                        if (/\.zip$/i.test(rel.assets[j].name)) { asset = rel.assets[j]; break; }
                    }
                }

                var item = document.createElement('div');
                item.className = 'version-item';
                if (compareVersions(ver, MTX_VERSION) === 0) item.classList.add('current');

                var tag = document.createElement('span');
                tag.className = 'vi-tag';
                tag.textContent = 'v' + ver;
                item.appendChild(tag);

                if (idx === 0) {
                    var badge = document.createElement('span');
                    badge.className = 'vi-badge latest';
                    badge.textContent = 'LATEST';
                    item.appendChild(badge);
                }

                if (compareVersions(ver, MTX_VERSION) === 0) {
                    var instBadge = document.createElement('span');
                    instBadge.className = 'vi-badge installed';
                    instBadge.textContent = 'INSTALLED';
                    item.appendChild(instBadge);
                }

                if (asset && compareVersions(ver, MTX_VERSION) !== 0) {
                    item.addEventListener('click', function() {
                        if (item.classList.contains('installing')) return;
                        item.classList.add('installing');
                        tag.textContent = 'Installing...';
                        latestRelease = { version: ver, downloadUrl: asset.browser_download_url };
                        installUpdate(function(ok) {
                            if (ok) {
                                versionDropdown.classList.remove('open');
                            } else {
                                item.classList.remove('installing');
                                tag.textContent = 'v' + ver;
                            }
                        });
                    });
                }

                versionDropdown.appendChild(item);
            })(releases[i], i);
        }
    }

    function checkForUpdates() {
        if (!nodeHttps || MTX_GITHUB_REPO.indexOf('OWNER') !== -1) return;

        httpGet('https://api.github.com/repos/' + MTX_GITHUB_REPO + '/releases/latest', function(err, body) {
            if (err) return;
            try {
                var data = JSON.parse(body);
                if (!data.tag_name || !data.assets || !data.assets.length) return;
                var version = data.tag_name.replace(/^v/i, '');
                if (compareVersions(version, MTX_VERSION) <= 0) return;

                var asset = null;
                for (var i = 0; i < data.assets.length; i++) {
                    if (/\.zip$/i.test(data.assets[i].name)) { asset = data.assets[i]; break; }
                }
                if (!asset) return;

                latestRelease = { version: version, downloadUrl: asset.browser_download_url };
                var bar = document.getElementById('updateBar');
                var msg = document.getElementById('updateMsg');
                if (bar && msg) {
                    msg.textContent = 'v' + version + ' available' +
                        (data.body ? ' — ' + data.body.split('\n')[0] : '');
                    bar.classList.remove('hidden');
                }
            } catch(e) {}
        });
    }

    function downloadUpdate(url, dest, cb) {
        if (!nodeHttps) { cb(new Error('Node not available')); return; }

        var parsed = nodeUrl.parse(url);
        var mod = parsed.protocol === 'https:' ? nodeHttps : nodeHttp;
        var reqOpts = {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            headers: { 'User-Agent': 'MTX-Tools-Updater' }
        };

        mod.get(reqOpts, function(res) {
            if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303) {
                downloadUpdate(res.headers.location, dest, cb);
                return;
            }
            if (res.statusCode !== 200) { cb(new Error('HTTP ' + res.statusCode)); return; }

            var stream = nodeFs.createWriteStream(dest);
            res.pipe(stream);
            stream.on('finish', function() { stream.close(); });
            stream.on('close', function() { cb(null); });
            stream.on('error', function(e) { cb(e); });
        }).on('error', function(e) { cb(e); });
    }

    function installUpdate(cb) {
        if (!latestRelease || !nodeChildProcess) { if (cb) cb(false); return; }

        var bar = document.getElementById('updateBar');
        var msg = document.getElementById('updateMsg');
        var btn = document.getElementById('updateBtn');
        if (!bar || !msg || !btn) { if (cb) cb(false); return; }

        btn.disabled = true;
        btn.textContent = '...';
        bar.classList.add('downloading');
        msg.textContent = 'Downloading v' + latestRelease.version + '...';

        var tmpDir = nodeOs.tmpdir();
        var zipPath = nodePath.join(tmpDir, 'mtx-update.zip');
        var extractDir = nodePath.join(tmpDir, 'mtx-update-extract');
        var downloadUrl = latestRelease.downloadUrl;

        var rawExtPath = csInterface.getSystemPath('extension');
        if (rawExtPath.indexOf('file:///') === 0) rawExtPath = rawExtPath.substring(8);
        else if (rawExtPath.indexOf('file://') === 0) rawExtPath = rawExtPath.substring(7);
        rawExtPath = decodeURIComponent(rawExtPath);
        var extensionDir = nodePath.resolve(rawExtPath);

        downloadUpdate(downloadUrl, zipPath, function(err) {
            if (err) {
                msg.textContent = 'Download failed: ' + err.message;
                btn.disabled = false;
                btn.textContent = 'Retry';
                bar.classList.remove('downloading');
                addLog('Download failed: ' + err.message, 'error');
                if (cb) cb(false);
                return;
            }

            msg.textContent = 'Installing...';

            var statusFile = nodePath.join(tmpDir, 'mtx_update_status.txt');
            try { nodeFs.unlinkSync(statusFile); } catch(ignore) {}

            var ps = [
                "$ErrorActionPreference = 'Stop'",
                "try {",
                "  if (Test-Path '" + extractDir.replace(/'/g, "''") + "') { Remove-Item '" + extractDir.replace(/'/g, "''") + "' -Recurse -Force }",
                "  Expand-Archive -Path '" + zipPath.replace(/'/g, "''") + "' -DestinationPath '" + extractDir.replace(/'/g, "''") + "' -Force",
                "  $src = '" + extractDir.replace(/'/g, "''") + "'",
                "  $items = Get-ChildItem $src",
                "  if ($items.Count -eq 1 -and $items[0].PSIsContainer) { $src = $items[0].FullName }",
                "  Copy-Item -Path (Join-Path $src '*') -Destination '" + extensionDir.replace(/'/g, "''") + "' -Recurse -Force",
                "  Remove-Item '" + zipPath.replace(/'/g, "''") + "' -Force -ErrorAction SilentlyContinue",
                "  Remove-Item '" + extractDir.replace(/'/g, "''") + "' -Recurse -Force -ErrorAction SilentlyContinue",
                "  'OK' | Out-File -FilePath '" + statusFile.replace(/'/g, "''") + "' -Encoding utf8",
                "} catch {",
                "  $_.Exception.Message | Out-File -FilePath '" + statusFile.replace(/'/g, "''") + "' -Encoding utf8",
                "  exit 1",
                "}"
            ].join("\r\n");

            var scriptPath = nodePath.join(tmpDir, 'mtx_update.ps1');
            nodeFs.writeFileSync(scriptPath, ps, 'utf8');

            try {
                nodeChildProcess.execSync(
                    'powershell.exe -ExecutionPolicy Bypass -Command "Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList \'-ExecutionPolicy Bypass -File \\\"' +
                    scriptPath.replace(/\\/g, '\\\\').replace(/"/g, '\\"') +
                    '\\\"\'\"',
                    { timeout: 60000, windowsHide: true }
                );
            } catch(e) {
                // UAC denied — Start-Process itself failed
            }

            try { nodeFs.unlinkSync(scriptPath); } catch(ignore) {}

            var updateOk = false;
            try {
                var statusResult = nodeFs.readFileSync(statusFile, 'utf8').replace(/^﻿/, '').trim();
                updateOk = (statusResult === 'OK');
                if (!updateOk) {
                    msg.textContent = 'Install failed: ' + statusResult;
                }
                nodeFs.unlinkSync(statusFile);
            } catch(e) {
                msg.textContent = 'Install failed (UAC denied or no response)';
                addLog('Install failed', 'error');
            }

            if (updateOk) {
                bar.classList.remove('downloading');
                bar.classList.add('done');
                msg.textContent = 'v' + latestRelease.version + ' installed! Restart After Effects to apply.';
                btn.style.display = 'none';
                document.getElementById('updateDismiss').style.display = 'none';
                addLog('v' + latestRelease.version + ' installed — restart AE', 'success');
                if (cb) cb(true);
            } else {
                btn.disabled = false;
                btn.textContent = 'Retry';
                bar.classList.remove('downloading');
                if (cb) cb(false);
            }
        });
    }

    addClick('updateBtn', installUpdate);
    addClick('updateDismiss', function() {
        var bar = document.getElementById('updateBar');
        if (bar) bar.classList.add('hidden');
    });

    setTimeout(checkForUpdates, 3000);

})();

