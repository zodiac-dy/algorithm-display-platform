// Web Worker 处理 localfile_list 消息
self.onmessage = function(e) {
  if (e.data.operation === 'localfile_list') {
    const fileList = e.data.params.fileList;
    console.log('Worker received file list:', fileList);
    
    // 处理文件列表数据
    const processedData = {
      type: 'localfile_list',
      fileList: fileList
    };
    
    // 发送处理后的数据回主线程
    self.postMessage(processedData);
  }
};