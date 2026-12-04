const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;
const archiver = require('archiver');

// --- CLOUDINARY CONFIG ---
cloudinary.config({
  cloud_name: 'eqzwcuhn',
  api_key: '964118893375683',
  api_secret: '1pnbMRIsNJIdFyrAHacZBnryA3Q' // <--- PUT YOUR REAL SECRET HERE
});

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = 'https://file-share-app-pz3k.onrender.com';

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: (req, file) => {
    // Safe fallback for session ID
    const sessionId = req.body.sessionId || uuidv4();
    
    return {
      folder: 'file-share-app',
      resource_type: 'auto',
      public_id: `${sessionId}---${uuidv4()}---${Buffer.from(file.originalname, 'latin1').toString('utf8')}`
    };
  },
});
const upload = multer({ storage: storage });

// ---------- Home page ----------
app.get('/', (req, res) => {
    const html = [
        '<!DOCTYPE html><html><head><title>File Share</title>',
        '<style>',
        'body { font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; }',
        'form, .box { background: #f5f5f5; padding: 20px; border-radius: 8px; margin-bottom: 20px; }',
        'input[type="text"], input[type="file"] { margin: 10px 0; display: block; width: 100%; padding: 8px; }',
        'button { background: #007bff; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; }',
        'button:hover { background: #0056b3; }',
        '</style></head><body>',
        '<h2>📤 Create or Add to a Share Link</h2>',
        '<div class="box"><label><strong>Option 1: Create a New Link</strong></label>',
        '<form id="newForm" enctype="multipart/form-data"><input type="file" name="files" multiple required><button type="submit">Create New Link & Upload</button></form></div>',
        '<div class="box"><label><strong>Option 2: Add files to an Existing Link</strong></label>',
        '<form id="addForm" enctype="multipart/form-data"><input type="text" id="existingLink" placeholder="Paste your existing share link here..." required><input type="file" name="files" multiple required><button type="submit" style="background:#28a745;">Add Files to Link</button></form></div>',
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
        'document.getElementById("newForm").addEventListener("submit", (e) => { e.preventDefault(); handleUpload(e.target, "/upload-new", null); });',
        'document.getElementById("addForm").addEventListener("submit", (e) => { e.preventDefault(); const link = document.getElementById("existingLink").value; const sessionId = link.split("/").pop(); if(!sessionId) return alert("Invalid link"); handleUpload(e.target, "/upload-add", sessionId); });',
        '</script></body></html>'
    ].join('\n');
    res.send(html);
});

// ---------- API: Create New Link ----------
app.post('/upload-new', upload.array('files', 20), (req, res) => {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files.' });
    
    // The sessionId is the first part of the first uploaded file's public_id
    const fullId = req.files[0].filename; 
    const sessionId = fullId.split('/').pop().split('---')[0]; 
    
    res.json({ shareUrl: `https://file-share-app-pz3k.onrender.com/share/${sessionId}` });
});

// ---------- API: Add to Existing Link ----------
app.post('/upload-add', upload.array('files', 20), (req, res) => {
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files.' });
    
    const sessionId = req.body.sessionId;
    if(!sessionId) return res.status(400).json({ error: 'No Session ID provided.' });

    res.json({ shareUrl: `https://file-share-app-pz3k.onrender.com/share/${sessionId}` });
});

// ---------- Receiver's Shared Page ----------
app.get('/share/:id', async (req, res) => {
    const sessionId = req.params.id;
    try {
        const result = await cloudinary.api.resources({
            type: 'upload',
            prefix: `file-share-app/${sessionId}`,
            max_results: 500
        });
        
        if (!result.resources || result.resources.length === 0) {
            return res.status(404).send('<h2>❌ Link not found or expired</h2>');
        }

        let listHtml = '';
        result.resources.forEach(f => {
            // Get the original name
            const originalName = f.public_id.split('---').pop();
            // Encode the public_id to safely pass it in the URL
            const encodedId = encodeURIComponent(f.public_id);
            
            listHtml += `<div class="file-card">
                <span>📄 ${originalName}</span>
                <a href="/download/${encodedId}" style="color: #007bff;">Download</a>
            </div>`;
        });

        const html = [
            '<!DOCTYPE html><html><head><title>Shared Files</title>',
            '<style>',
            'body { font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; }',
            '.file-card { background: #f9f9f9; border: 1px solid #ddd; padding: 15px; margin-bottom: 10px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }',
            '.btn { display: inline-block; background: #28a745; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; margin-bottom: 20px; }',
            '</style></head><body>',
            '<h2>📂 Shared Files</h2>',
            '<a href="/download-all/' + sessionId + '" class="btn">⬇ Download All as ZIP</a>',
            '<div>' + listHtml + '</div>',
            '<p style="color:#666; font-size:12px; margin-top:30px;">Refresh this page to see any newly added files.</p>',
            '</body></html>'
        ].join('\n');
        res.send(html);
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// ---------- Download Single File (FIXED) ----------
// ---------- Download Single File (Reliable Stream Method) ----------
const https = require('https');

app.get('/download/:publicId', (req, res) => {
    try {
        const publicId = decodeURIComponent(req.params.publicId);
        const originalName = publicId.split('---').pop();
        
        // Manually construct the Cloudinary URL without any transformations
        // This bypasses the SDK's 'auto' extension bug for documents
        const cloudinaryUrl = `https://res.cloudinary.com/eqzwcuhn/image/upload/${publicId}`;

        // Set headers to force the browser to download the file with its original name
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalName)}"`);

        // Fetch the file from Cloudinary and stream it directly to the user
        https.get(cloudinaryUrl, (fileStream) => {
            if (fileStream.statusCode !== 200) {
                return res.status(404).send('File not found in Cloudinary');
            }
            // Pipe the file data directly to the user's browser
            fileStream.pipe(res);
        }).on('error', (err) => {
            res.status(500).send('Error downloading file');
        });

    } catch (err) {
        console.error("Download Error:", err);
        res.status(500).send('Error generating download link.');
    }
});

// ---------- Download All (ZIP) ----------
app.get('/download-all/:sessionId', async (req, res) => {
    const sessionId = req.params.sessionId;
    try {
        const result = await cloudinary.api.resources({
            type: 'upload',
            prefix: `file-share-app/${sessionId}`,
            max_results: 500
        });

        if (!result.resources || result.resources.length === 0) return res.status(404).send('No files found.');

        res.attachment(`${sessionId}.zip`);
        const archive = archiver('zip', { zlib: { level: 9 } });
        archive.on('error', (err) => res.status(500).send({ error: err.message }));
        archive.pipe(res);

        for (const file of result.resources) {
            const originalName = file.public_id.split('---').pop();
            const fileRes = await fetch(file.secure_url);
            const buffer = Buffer.from(await fileRes.arrayBuffer());
            archive.append(buffer, { name: originalName });
        }

        archive.finalize();
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

app.listen(PORT, () => {
    console.log('✅ Server running on port ' + PORT);
});