// Web Worker处理心跳响应
self.onmessage = function(event) {
  const response = event.data
  // 打印心跳响应
  console.log('Worker收到心跳响应:', response)
  
  // 处理心跳响应数据
  if (response.operation === 'trainheartbeat') {
    // 返回处理后的数据给主线程
    self.postMessage(response)
  }
}