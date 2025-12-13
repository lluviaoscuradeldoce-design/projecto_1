const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http'); // Required for Socket.IO
const socketIo = require('socket.io'); // Required for Socket.IO

const app = express();
const server = http.createServer(app); // Create HTTP server and wrap the Express app
const io = socketIo(server); // Initialize Socket.IO
require('dotenv').config(); // Load environment variables

// Gemini AI Setup
const { GoogleGenerativeAI } = require("@google/generative-ai");
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-pro" });

const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_PATH = path.join(__dirname, 'db.json');
const CHAT_HISTORY_PATH = path.join(__dirname, 'chat_history.json'); // Path for chat history

// Ensure the uploads directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR);
}

// Load chat history or initialize an empty array
let chatHistory = [];
if (fs.existsSync(CHAT_HISTORY_PATH)) {
    try {
        chatHistory = JSON.parse(fs.readFileSync(CHAT_HISTORY_PATH, 'utf8'));
    } catch (e) {
        console.error('Error loading chat history:', e);
    }
}

// Function to save chat history
const saveChatHistory = () => {
    fs.writeFile(CHAT_HISTORY_PATH, JSON.stringify(chatHistory, null, 2), (err) => {
        if (err) {
            console.error('Error saving chat history:', err);
        }
    });
};

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('A user connected');

    // Send chat history to the newly connected client
    socket.emit('chat history', chatHistory);

    socket.on('chat message', async (msg) => {
        // msg structure expected: { text: "hola", user: "Diseño" }
        const user = msg.user || 'Anónimo';
        const text = msg.text || '';

        const messageWithTimestamp = {
            text: text,
            user: user,
            timestamp: new Date()
        };

        const isPrivate = text.toLowerCase().startsWith('/ia');
        const isPublicAI = text.toLowerCase().includes('@gemini');

        if (isPrivate) {
            // PRIVATE MODE (/ia)
            // 1. Mirror user's private message back to ONLY them
            const privateUserMsg = {
                text: text,
                user: user,
                timestamp: new Date(),
                isPrivate: true
            };
            socket.emit('chat message', privateUserMsg);

            try {
                const prompt = text.replace(/^\/ia/i, '').trim();
                const result = await model.generateContent(prompt);
                const response = await result.response;
                const aiText = response.text();

                const aiMessage = {
                    text: aiText,
                    user: '🤖 Gemini (Privado)',
                    timestamp: new Date(),
                    isPrivate: true
                };
                socket.emit('chat message', aiMessage);

            } catch (error) {
                console.error("Gemini Error:", error);
                socket.emit('chat message', {
                    text: "Error privado: Verifica la API Key.",
                    user: '🤖 Gemini (Privado)',
                    timestamp: new Date(),
                    isPrivate: true
                });
            }
            return; // Stop here, don't save to DB or broadcast
        }

        // STANDARD PUBLIC MESSAGE
        // 1. Save and broadcast User Message
        chatHistory.push(messageWithTimestamp);
        saveChatHistory();
        io.emit('chat message', messageWithTimestamp);

        // 3. Check for Public AI Trigger (@gemini)
        if (isPublicAI) {
            try {
                // Extract clean prompt
                const prompt = text.replace(/@gemini/i, '').trim();

                // Call Gemini
                const result = await model.generateContent(prompt);
                const response = await result.response;
                const aiText = response.text();

                // Create AI Message
                const aiMessage = {
                    text: aiText,
                    user: '🤖 Gemini',
                    timestamp: new Date()
                };

                // Save and broadcast AI Message
                chatHistory.push(aiMessage);
                saveChatHistory();
                io.emit('chat message', aiMessage);

            } catch (error) {
                console.error("Gemini Error:", error);
                const errorMessage = {
                    text: "Lo siento, tuve un error al procesar tu solicitud. Verifica mi API Key.",
                    user: '🤖 Gemini',
                    timestamp: new Date()
                };
                io.emit('chat message', errorMessage);
            }
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected');
    });
});

// --- HELPER FUNCTIONS ---

// Auto-Archiving Logic (The Housekeeper)
const checkArchiving = () => {
    console.log('Running Auto-Archiver...');
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) return console.error('Error reading DB for archiving:', err);

        let db = JSON.parse(data);
        let changed = false;
        const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
        const now = new Date().getTime();

        db = db.map(file => {
            if (file.status === 'completado' && !file.archived) {
                const uploadDate = new Date(file.uploadTimestamp).getTime();
                if (now - uploadDate > SEVEN_DAYS_MS) {
                    console.log(`Archiving file: ${file.originalName}`);
                    file.archived = true;
                    changed = true;
                }
            }
            return file;
        });

        if (changed) {
            fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
                if (err) console.error('Error saving DB after archiving:', err);
                else {
                    console.log('Auto-archiving completed successfully.');
                    io.emit('refresh files'); // Refresh clients to remove archived files
                }
            });
        }
    });
};

// Run Archiver every 6 hours
setInterval(checkArchiving, 6 * 60 * 60 * 1000);
// Also run once on startup (with a slight delay to ensure DB is readable)
setTimeout(checkArchiving, 5000);

// Configure Multer for file storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const originalName = path.parse(file.originalname).name;
        const extension = path.extname(file.originalname);
        cb(null, `${originalName}-${uniqueSuffix}${extension}`);
    }
});

const upload = multer({ storage: storage });

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // Serve the frontend
app.use('/uploads', express.static(UPLOAD_DIR)); // Serve uploaded files
app.use('/alerta_mp3', express.static(path.join(__dirname, 'alerta_mp3'))); // Serve alert sound

// Route for file upload
app.post('/upload', upload.single('designFile'), (req, res) => {
    if (!req.file) {
        return res.status(400).send('No file uploaded.');
    }

    const newFile = {
        originalName: req.file.originalname,
        filename: req.file.filename,
        path: `/uploads/${req.file.filename}`,
        uploadTimestamp: new Date(),
        status: 'nuevo', // Default status
        priority: req.body.priority || 'normal',
        tags: req.body.tags ? JSON.parse(req.body.tags) : [],
        notes: req.body.notes || '',
        comments: [],
        archived: false
    };

    // Read db.json, add new file record, and write back
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }
        const db = JSON.parse(data);
        db.unshift(newFile); // Add to the beginning of the array
        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                return res.status(500).send('Error saving file metadata.');
            }
            console.log(`File uploaded and metadata saved: ${req.file.filename}`);

            // Notify all clients that a new file has been uploaded
            io.emit('file-uploaded', newFile);

            res.status(200).json(newFile);
        });
    });
});

// Route for listing files
app.get('/files', (req, res) => {
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Unable to scan files.');
        }
        res.status(200).json(JSON.parse(data));
    });
});

// Route for marking a file as downloaded and serving it
app.get('/download/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join(UPLOAD_DIR, filename);

    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileIndex = db.findIndex(file => file.filename === filename);

        if (fileIndex === -1) {
            return res.status(404).send('File not found in database.');
        }

        // Mark as 'in production'
        db[fileIndex].status = 'en-produccion';

        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                // Don't block the download, just log the error
            }

            io.emit('refresh files'); // Notify clients of the status change

            // Proceed to download the file
            res.download(filePath, db[fileIndex].originalName, (err) => {
                if (err) {
                    console.error('Error during file download:', err);
                    if (!res.headersSent) {
                        res.status(500).send('Error downloading file.');
                    }
                }
            });
        });
    });
});

// Route for deleting a file
app.delete('/files/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join(UPLOAD_DIR, filename);

    // 1. Read the database
    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileRecord = db.find(file => file.filename === filename);

        if (!fileRecord) {
            return res.status(404).send('File not found in database.');
        }

        // 2. Delete the physical file
        fs.unlink(filePath, (err) => {
            if (err) {
                // If file doesn't exist on disk, we can still proceed to remove it from DB
                if (err.code !== 'ENOENT') {
                    console.error('Error deleting file:', err);
                    return res.status(500).send('Error deleting file.');
                }
            }

            // 3. Filter out the deleted file from the database array
            const updatedDb = db.filter(file => file.filename !== filename);

            // 4. Write the updated database back to db.json
            fs.writeFile(DB_PATH, JSON.stringify(updatedDb, null, 2), (err) => {
                if (err) {
                    console.error('Error writing to database file:', err);
                    return res.status(500).send('Error updating database.');
                }
                io.emit('refresh files'); // Notify clients
                console.log(`File deleted and metadata updated: ${filename}`);
                res.status(200).json({ message: 'File deleted successfully!' });
            });
        });
    });
});

// Route for updating file status
app.patch('/files/:filename', (req, res) => {
    const filename = req.params.filename;
    const { status } = req.body; // Extract status from request body

    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileIndex = db.findIndex(file => file.filename === filename);

        if (fileIndex === -1) {
            return res.status(404).send('File not found in database.');
        }

        // Update the status
        if (status) {
            db[fileIndex].status = status;
        }

        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                return res.status(500).send('Error updating database.');
            }
            io.emit('refresh files'); // Notify all clients to refresh their file lists
            res.status(200).json(db[fileIndex]);
        });
    });
});

// Route for adding a comment
app.post('/files/:filename/comments', (req, res) => {
    const filename = req.params.filename;
    const { comment } = req.body;

    if (!comment) {
        return res.status(400).send('Comment text is required.');
    }

    fs.readFile(DB_PATH, 'utf8', (err, data) => {
        if (err) {
            console.error('Error reading database file:', err);
            return res.status(500).send('Error processing file metadata.');
        }

        let db = JSON.parse(data);
        const fileIndex = db.findIndex(file => file.filename === filename);

        if (fileIndex === -1) {
            return res.status(404).send('File not found in database.');
        }

        const newComment = {
            text: comment,
            timestamp: new Date()
        };

        if (!db[fileIndex].comments) {
            db[fileIndex].comments = [];
        }
        db[fileIndex].comments.push(newComment);

        fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), (err) => {
            if (err) {
                console.error('Error writing to database file:', err);
                return res.status(500).send('Error updating database.');
            }
            io.emit('refresh files');
            res.status(200).json(newComment);
        });
    });
});

// Start the server
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
