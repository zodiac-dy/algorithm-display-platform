<!DOCTYPE html>
<html>
<head>
    <title>文件上传</title>
    <style>
        .container {
            max-width: 800px;
            margin: 2rem auto;
            padding: 20px;
            box-shadow: 0 0 10px rgba(0,0,0,0.1);
        }
        .progress-container {
            height: 30px;
            background-color: #f5f5f5;
            border-radius: 15px;
            overflow: hidden;
            margin: 20px 0;
        }
        .progress-bar {
            height: 100%;
            width: 0%;
            background: linear-gradient(45deg, #4CAF50, #45a049);
            transition: width 0.3s ease;
        }
        #fileInput {
            margin: 20px 0;
            padding: 10px;
        }
        button {
            background: #2196F3;
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 25px;
            cursor: pointer;
            transition: background 0.3s;
        }
        button:hover {
            background: #1976D2;
        }
    </style>
</head>
<body>
    <div class="container">
        <input type="file" id="fileInput" multiple>
        <button onclick="startUpload()">开始上传</button>
        <div class="progress-container">
            <div class="progress-bar"></div>
        </div>
        <div id="status">选择文件后点击上传按钮</div>
    </div>

    <script>
        let session_id = null;
        let totalSize = 0;
        let uploadedSize = 0;

        async function startUpload() {
            const files = document.getElementById('fileInput').files;
            if (files.length === 0) {
                updateStatus('请先选择文件');
                return;
            }

            const metaWs = new WebSocket('ws://localhost:8000/ws2');
            await new Promise(resolve => metaWs.onopen = resolve);
            totalSize = Array.from(files).reduce((sum, file) => sum + file.size, 0);

            metaWs.send(JSON.stringify({
                type: 'upload_request',
                file_count: files.length,
                total_size: totalSize
            }));

            const response = await new Promise(resolve => {
                metaWs.onmessage = event => resolve(JSON.parse(event.data));
            });
            session_id = response.session_id;
            metaWs.close();

            updateStatus('正在上传文件...');
            // 并行上传所有文件
            await Promise.all(Array.from(files).map(file => 
                uploadFile(file, session_id)
            ));
            updateStatus('所有文件上传完成');
        }

        async function uploadFile(file, sessionId) {
            const CHUNK_SIZE = 1024 * 1024;
            const dataWs = new WebSocket('ws://localhost:8000/ws');
            let fileUploaded = 0;
            
            try {
                // 等待连接建立
                await new Promise((resolve, reject) => {
                    dataWs.onopen = resolve;
                    dataWs.onerror = reject;
                });

                // 发送文件元数据（JSON格式）
                dataWs.send(JSON.stringify({
                    session_id: sessionId,
                    name: file.name,
                    size: file.size,
                    hash: await calculateHash(file)
                }));

                // 严格顺序发送分块
                let offset = 0;
                while (offset < file.size) {
                    const chunk = file.slice(offset, offset + CHUNK_SIZE);
                    
                    // 直接发送分块数据
                    dataWs.send(await chunk.arrayBuffer());
                    fileUploaded += chunk.size;
                    uploadedSize += chunk.size;
                    updateProgress();
                    
                    offset += chunk.size;
                }

            } catch (error) {
                updateStatus(`上传错误: ${error.message}`);
            } finally {
                dataWs.close();
            }
        }

        async function calculateHash(file) {
            const buffer = await file.arrayBuffer();
            const hash = await crypto.subtle.digest('SHA-256', buffer);
            return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
        }

        function updateProgress() {
            const progress = (uploadedSize / totalSize * 100).toFixed(1);
            document.querySelector('.progress-bar').style.width = `${progress}%`;
        }

        function updateStatus(text) {
            document.getElementById('status').textContent = text;
        }
    </script>
</body>
</html>