const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const archiver = require('archiver');

const app = express();
const PORT = 3000;

const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// ---------- Multer setup ----------
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueId = uuidv4();
        const safeOriginalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        // We save the file as: SessionID---UniqueID---Filename
        const sessionId = req.body.sessionId || 'temp';
        cb(null, `${sessionId}---${uniqueId}---${safeOriginalName}`);
    }
});
const upload = multer({ storage });

// ---------- Home page (Uploader) ----------
app.get('/', (req, res) => {
    const html = [
        '<!DOCTYPE html><html><head><title>File Share</title>',
        '<style>',
        'body { font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; }',
        'form, .box { background: #f5f5f5; padding: 20px; border-radius: 8px; margin-bottom: 20px; }',
        'input[type="text"], input[type="file"] { margin: 10px 0; display: block; width: 100%; padding: 8px; }',
        'button { background: #007bff; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; }',
        'button:hover { background: #0056b3; }',
        '.file-card { background: #fff; border: 1px solid #ddd; border-radius: 6px; padding: 12px; margin-bottom: 10px; display: flex; justify-content: space-between; }',
        '</style></head><body>',
        '<h2>📤 Create or Add to a Share Link</h2>',
        '<div class="box">',
        '   <label><strong>Option 1: Create a New Link</strong></label>',
        '   <form id="newForm" enctype="multipart/form-data">',
        '       <input type="file" name="files" multiple required>',
        '       <button type="submit">Create New Link & Upload</button>',
        '   </form>',
        '</div>',
        '<div class="box">',
        '   <label><strong>Option 2: Add files to an Existing Link</strong></label>',
        '   <form id="addForm" enctype="multipart/form-data">',
        '       <input type="text" id="existingLink" placeholder="Paste your existing share link here..." required>',
        '       <input type="file" name="files" multiple required>',
        '       <button type="submit" style="background:#28a745;">Add Files to Link</button>',
        '   </form>',
        '</div>',
        '<div class="result" id="result"></div>',
        '<script>',
        'async function handleUpload(form, url, sessionId) {',
        '    const result = document.getElementById("result");',
        '    result.innerHTML = "<p>Uploading…</p>";',
        '    const formData = new FormData(form);',
        '    if(sessionId) formData.append("sessionId", sessionId);',
        '    try {',
        '        const res = await fetch(url, { method: "POST", body: formData });',
        '        const data = await res.json();',
        '        if (!res.ok) throw new Error(data.error || "Upload failed");',
        '        result.innerHTML = `<div class="box"><h3>✅ Success!</h3><p>Share this link:</p><div style="background:#e7f3ff; padding:10px; word-break:break-all;"><a href="${data.shareUrl}" target="_blank">${data.shareUrl}</a></div></div>`;',
        '        form.reset();',
        '    } catch (err) {',
        '        result.innerHTML = "<p style=\'color:red;\'>Error: " + err.message + "</p>";',
        '    }',
        '}',
        'document.getElementById("newForm").addEventListener("submit", (e) => {',
        '    e.preventDefault();',
        '    handleUpload(e.target, "/upload-new", null);',
        '});',
        'document.getElementById("addForm").addEventListener("submit", (e) => {',
        '    e.preventDefault();',
        '    const link = document.getElementById("existingLink").value;',
        '    const sessionId = link.split("/").pop();',
        '    if(!sessionId) return alert("Invalid link");',
        '    handleUpload(e.target, "/upload-add", sessionId);',
        '});',
        '</script></body></html>'
    ].join('\n');
    res.send(html);
});

// ---------- API: Create New Link ----------
app.post('/upload-new', upload.array('files', 20), (req, res) => {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files.' });
    const sessionId = uuidv4();
    
    // Rename temp files to include the new session ID
    req.files.forEach(file => {
        const parts = file.filename.split('---');
        const originalName = parts[2];
        const newName = `${sessionId}---${uuidv4()}---${originalName}`;
        fs.renameSync(path.join(uploadDir, file.filename), path.join(uploadDir, newName));
    });

    res.json({ shareUrl: `http://localhost:${PORT}/share/${sessionId}` });
});

// ---------- API: Add to Existing Link ----------
app.post('/upload-add', upload.array('files', 20), (req, res) => {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files.' });
    const sessionId = req.body.sessionId;
    if (!sessionId) return res.status(400).json({ error: 'Session ID missing.' });

    // Rename temp files to include the existing session ID
    req.files.forEach(file => {
        const parts = file.filename.split('---');
        const originalName = parts[2];
        const newName = `${sessionId}---${uuidv4()}---${originalName}`;
        fs.renameSync(path.join(uploadDir, file.filename), path.join(uploadDir, newName));
    });

    res.json({ shareUrl: `http://localhost:${PORT}/share/${sessionId}` });
});

// ---------- Receiver's Shared Page ----------
app.get('/share/:id', (req, res) => {
    const sessionId = req.params.id;
    fs.readdir(uploadDir, (err, files) => {
        if (err) return res.status(500).send('Server Error');
        
        // Find all files belonging to this session
        const sessionFiles = files.filter(f => f.startsWith(sessionId + '---'));
        
        if (sessionFiles.length === 0) return res.status(404).send('<h2>❌ Link not found or expired</h2>');

        let listHtml = '';
        sessionFiles.forEach(f => {
            const originalName = f.split('---')[2];
            listHtml += `<div class="file-card">
                <span>📄 ${originalName}</span>
                <a href="/download/${f}" style="color: #007bff;">Download</a>
            </div>`;
        });

        const html = [
            '<!DOCTYPE html><html><head><title>Shared Files</title>',
            '<style>',
            'body { font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; }',
            '.file-card { background: #f9f9f9; border: 1px solid #ddd; padding: 15px; margin-bottom: 10px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }',
            '.btn { display: inline-block; background: #28a745; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; margin-bottom: 20px; }',
            '.btn:hover { background: #1e7e34; }',
            '</style></head><body>',
            '<h2>📂 Shared Files</h2>',
            '<a href="/download-all/' + sessionId + '" class="btn">⬇ Download All as ZIP</a>',
            '<div>' + listHtml + '</div>',
            '<p style="color:#666; font-size:12px; margin-top:30px;">Refresh this page to see any newly added files.</p>',
            '</body></html>'
        ].join('\n');
        res.send(html);
    });
});

// ---------- Download Single File ----------
app.get('/download/:filename', (req, res) => {
    const filePath = path.join(__dirname, 'uploads', req.params.filename);
    if (fs.existsSync(filePath)) {
        // Extract original name for the download
        const originalName = req.params.filename.split('---')[2];
        res.download(filePath, originalName);
    } else {
        res.status(404).send('File not found.');
    }
});

// ---------- Download All (ZIP) ----------
app.get('/download-all/:sessionId', (req, res) => {
    const sessionId = req.params.sessionId;
    fs.readdir(uploadDir, (err, files) => {
        if (err) return res.status(500).send('Server Error');
        
        const sessionFiles = files.filter(f => f.startsWith(sessionId + '---'));
        if (sessionFiles.length === 0) return res.status(404).send('No files found.');

        res.attachment(`${sessionId}.zip`);
        const archive = archiver('zip', { zlib: { level: 9 } });
        
        archive.on('error', (err) => res.status(500).send({ error: err.message }));
        archive.pipe(res);

        sessionFiles.forEach(file => {
            const originalName = file.split('---')[2];
            archive.file(path.join(uploadDir, file), { name: originalName });
        });

        archive.finalize();
    });
});

app.listen(PORT, () => {
    console.log('✅ Server running: http://localhost:' + PORT);
});