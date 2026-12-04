const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;
const archiver = require('archiver');
const https = require('https');

// --- CLOUDINARY CONFIG ---
cloudinary.config({
  cloud_name: 'eqzwcuhn',
  api_key: '964118893375683',
  api_secret: '1pnbMRIsNJIdFyrAHacZBnryA3Q' 
});

const app = express();
const PORT = process.env.PORT || 3000;

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: (req, file) => {
    const sessionId = req.headers['x-session-id'] || uuidv4();
    
    let originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    let safeName = originalName.replace(/[^a-zA-Z0-9.\-]/g, '_'); 

    return {
      folder: 'file-share-app',
      resource_type: 'auto',
      public_id: `${sessionId}---${uuidv4()}---${safeName}`
    };
  },
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 } 
});

// ---------- Home page ----------
app.get('/', (req, res) => {
    const html = [
        '<!DOCTYPE html><html><head><title>File Share</title>',
        '<style>',
        'body { font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; background-color: #f9f9f9; }',
        '.box { background: #fff; padding: 20px; border-radius: 8px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }',
        'h2 { color: #333; text-align: center; }',
        'h3 { color: #555; margin-top: 0; }',
        'input[type="text"], input[type="file"] { margin: 10px 0; display: block; width: 100%; padding: 8px; border: 1px solid #ccc; border-radius: 4px; box-sizing: border-box; }',
        'button { background: #0056b3; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; width: 100%; }',
        'button:hover { background: #004494; }',
        '.btn-green { background: #28a745; }',
        '.btn-green:hover { background: #218838; }',
        '.error-text { color: #d9534f; font-weight: bold; }',
        
        '.recent-item { border-bottom: 1px solid #eee; padding: 15px 0; }',
        '.recent-title { font-weight: bold; color: #333; font-size: 16px; margin-bottom: 5px; }',
        '.recent-link { font-size: 12px; color: #666; word-break: break-all; margin-bottom: 8px; }',
        '.btn-small { background: #6c757d; width: auto; padding: 6px 12px; font-size: 13px; display: inline-block; }',
        '.btn-small:hover { background: #5a6268; }',
        '</style></head><body>',
        '<h2>KOSPL File Sharing Portal</h2>',
        
        '<div class="box">',
        '<h3>Option 1: Create New Share Link</h3>',
        '<form id="newForm" enctype="multipart/form-data">',
        '<input type="text" id="linkName" placeholder="Name this link (e.g., KOSPL Invoices) - Optional">',
        '<input type="file" name="files" multiple required>',
        '<button type="submit">Create Link & Upload Files</button>',
        '</form>',
        '</div>',
        
        '<div class="box">',
        '<h3>Option 2: Add Files to Existing Link</h3>',
        '<form id="addForm" enctype="multipart/form-data">',
        '<input type="text" id="existingLink" placeholder="Paste existing share link" required>',
        '<input type="file" name="files" multiple required>',
        '<button type="submit" class="btn-green">Add Files to Existing Link</button>',
        '</form>',
        '</div>',

        '<!-- RECENT LINKS SECTION -->',
        '<div class="box" id="recentLinksBox" style="display: none;">',
        '<h3>Your Recent Links (Saved on this device)</h3>',
        '<div id="recentLinksList"></div>',
        '</div>',
        
        '<div class="result" id="result"></div>',
        '<script>',
        '// Function to save link to browser memory',
        'function saveLinkToMemory(url, name) {',
        '    let links = JSON.parse(localStorage.getItem("recentLinks") || "[]");',
        '    ',
        '    // Format old string links to object format to prevent breaking',
        '    links = links.map(l => typeof l === "string" ? { url: l, name: "Old Link (Unnamed)" } : l);',
        '',
        '    // Check if link already exists',
        '    const existingIndex = links.findIndex(l => l.url === url);',
        '    if (existingIndex !== -1) {',
        '        if (name) links[existingIndex].name = name; // Update name if provided',
        '    } else {',
        '        links.unshift({ url: url, name: name || "Untitled Link" }); // Add new to top',
        '    }',
        '',
        '    if (links.length > 10) links.pop(); // Keep only last 10',
        '    localStorage.setItem("recentLinks", JSON.stringify(links));',
        '    loadRecentLinks();',
        '}',
        '',
        '// Function to display links on page load',
        'function loadRecentLinks() {',
        '    let links = JSON.parse(localStorage.getItem("recentLinks") || "[]");',
        '    // Format old string links',
        '    links = links.map(l => typeof l === "string" ? { url: l, name: "Old Link (Unnamed)" } : l);',
        '',
        '    const box = document.getElementById("recentLinksBox");',
        '    const list = document.getElementById("recentLinksList");',
        '    ',
        '    if (links.length === 0) {',
        '        box.style.display = "none";',
        '        return;',
        '    }',
        '',
        '    box.style.display = "block";',
        '    list.innerHTML = links.map(link => {',
        '        return `<div class="recent-item">',
        '            <div class="recent-title">📁 ${link.name}</div>',
        '            <div class="recent-link"><a href="${link.url}" target="_blank">${link.url}</a></div>',
        '            <button class="btn-small" onclick="useLink(\'${link.url}\')">Add more files to this link</button>',
        '        </div>`;',
        '    }).join("");',
        '}',
        '',
        '// Function to auto-fill Option 2',
        'function useLink(link) {',
        '    document.getElementById("existingLink").value = link;',
        '    document.getElementById("existingLink").scrollIntoView({ behavior: "smooth", block: "center" });',
        '    document.getElementById("existingLink").focus();',
        '}',
        '',
        '// Load links when page opens',
        'window.onload = loadRecentLinks;',
        '',
        'async function handleUpload(form, url, sessionId) {',
        '    const result = document.getElementById("result");',
        '    result.innerHTML = "<div class=\'box\'><p>Uploading… please wait.</p></div>";',
        '    const formData = new FormData(form);',
        '    ',
        '    // Get the name typed by the user',
        '    const linkName = document.getElementById("linkName").value.trim();',
        '',
        '    if(!sessionId) {',
        '        sessionId = crypto.randomUUID();',
        '    }',
        '',
        '    try {',
        '        const res = await fetch(url, { ',
        '            method: "POST", ',
        '            body: formData,',
        '            headers: { "x-session-id": sessionId }',
        '        });',
        '        const data = await res.json();',
        '        if (!res.ok) throw new Error(data.error || "Server crashed.");',
        '        ',
        '        // Save the link and its custom name to browser memory',
        '        saveLinkToMemory(data.shareUrl, linkName);',
        '',
        '        result.innerHTML = `<div class="box"><h3>✅ Success!</h3><p>Share this link:</p><div style="background:#e7f3ff; padding:10px; border-radius:4px; word-break:break-all;"><a href="${data.shareUrl}" target="_blank">${data.shareUrl}</a></div></div>`;',
        '        form.reset();',
        '    } catch (err) {',
        '        result.innerHTML = "<div class=\'box\'><p class=\'error-text\'>Error: " + err.message + "</p></div>";',
        '    }',
        '}',
        '',
        'document.getElementById("newForm").addEventListener("submit", (e) => { e.preventDefault(); handleUpload(e.target, "/upload-new", null); });',
        'document.getElementById("addForm").addEventListener("submit", (e) => { e.preventDefault(); const link = document.getElementById("existingLink").value; const sessionId = link.split("/").pop(); if(!sessionId) return alert("Invalid link"); handleUpload(e.target, "/upload-add", sessionId); });',
        '</script></body></html>'
    ].join('\n');
    res.send(html);
});

// ---------- API: Create New Link ----------
app.post('/upload-new', (req, res) => {
    upload.array('files', 20)(req, res, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files were uploaded.' });
        const sessionId = req.headers['x-session-id'];
        res.json({ shareUrl: `https://file-share-app-pz3k.onrender.com/share/${sessionId}` });
    });
});

// ---------- API: Add to Existing Link ----------
app.post('/upload-add', (req, res) => {
    upload.array('files', 20)(req, res, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files were uploaded.' });
        const sessionId = req.headers['x-session-id'];
        res.json({ shareUrl: `https://file-share-app-pz3k.onrender.com/share/${sessionId}` });
    });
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
        
        if (!result.resources || result.resources.length === 0) return res.status(404).send('<h2>❌ Link not found or expired.</h2>');

        let listHtml = '';
        result.resources.forEach(f => {
            const originalName = f.public_id.split('---').pop();
            const encodedId = encodeURIComponent(f.public_id);
            listHtml += `<div style="background: #f9f9f9; border: 1px solid #ddd; padding: 15px; margin-bottom: 10px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center;">
                <span>📄 ${originalName}</span>
                <a href="/download/${encodedId}" style="color: #007bff; text-decoration: none; font-weight: bold;">Download</a>
            </div>`;
        });

        const html = [
            '<!DOCTYPE html><html><head><title>Shared Files</title>',
            '<style>body { font-family: Arial, sans-serif; max-width: 700px; margin: 40px auto; padding: 20px; }',
            '.btn { display: inline-block; background: #28a745; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; margin-bottom: 20px; }',
            '</style></head><body>',
            '<h2>📂 Shared Files (' + result.resources.length + ')</h2>',
            '<a href="/download-all/' + sessionId + '" class="btn">⬇ Download All as ZIP</a>',
            '<div>' + listHtml + '</div>',
            '</body></html>'
        ].join('\n');
        res.send(html);
    } catch (err) {
        res.status(500).send('Server Error: ' + err.message);
    }
});

// ---------- Download Single File ----------
app.get('/download/:publicId', async (req, res) => {
    try {
        const publicId = decodeURIComponent(req.params.publicId);
        const originalName = publicId.split('---').pop();
        
        const result = await cloudinary.api.resources({
            type: 'upload',
            prefix: publicId,
            max_results: 1
        });

        if (!result.resources || result.resources.length === 0) return res.status(404).send('File not found.');

        const fileUrl = result.resources[0].secure_url;
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalName)}"`);
        
        https.get(fileUrl, (fileStream) => {
            fileStream.pipe(res);
        }).on('error', (err) => {
            res.status(500).send('Error downloading file');
        });

    } catch (err) {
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