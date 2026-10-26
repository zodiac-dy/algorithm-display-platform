import { logger } from './logger'
import { ERR_CODE } from '../utils/constants.js'

// 生成requestID的函数
const genRequestId = (() => {
  let lastTimestamp = 0;
  let sequence = 0;
  return () => {
    const timestamp = Date.now();
    
    if (timestamp !== lastTimestamp) {
      lastTimestamp = timestamp;
      sequence = 0;
    }
    
    sequence++;
    return timestamp * 10 + sequence;
  };
})();

class WebSocketManager extends EventTarget {
  constructor() {
    super();
    this.ws = null
    this.token = localStorage.getItem('authToken') || null
    this.reconnectAttempts = 0
    this.maxReconnectAttempts = 5
    this.reconnectInterval = 3000
    this.messageQueue = []
    this.messageCallbacks = new Map()
    this.genReqId = genRequestId
  }

  async connect() {
      try {
        // 从配置文件读取IP地址
        const response = await fetch('/config.xml');
        const xmlText = await response.text();
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
        const ip = xmlDoc.querySelector('server ip').textContent || '192.168.1.18'; // 默认值防止配置缺失
        const port = xmlDoc.querySelector('server port').textContent || '8000'; // 默认值防止配置缺失
        const gateway = xmlDoc.querySelector('server gateway').textContent || 'projectimmi';
        console.log(`Connecting to WebSocket server at ws://${ip}:${port}/${gateway}`)
        this.ws = new WebSocket(`ws://${ip}:${port}/${gateway}`)

        this.ws.onopen = () => {
          this.reconnectAttempts = 0
          this.processMessageQueue()
          // 通知页面重新挂载消息监听，避免重连后丢失心跳
          this.dispatchEvent(new Event('open'))
        }

        this.ws.onmessage = (event) => {
          // console.log('WebSocket raw message:', event.data)
          const response = JSON.parse(event.data)
          // console.log('WebSocket parsed response:', response)
          logger.logResponse({
            status: response.status,
            data: response
          })
          
          // 处理登录响应，保存token
          if (response.operation === 'user_login' && response.status === ERR_CODE.SUCCESS) {
            this.token = response.authToken
            localStorage.setItem('authToken', this.token)
          }
          
          // 调用对应的回调函数
          const callback = this.messageCallbacks.get(response.requestID)
          if (callback) {
            callback(response)
            this.messageCallbacks.delete(response.requestID)
          }
        }

        this.ws.onclose = () => {
          if (this.reconnectAttempts < this.maxReconnectAttempts) {
            setTimeout(() => this.reconnect(), this.reconnectInterval)
          }
        }

        this.ws.onerror = (error) => {
          logger.logError(error)
        }
      } catch (error) {
        logger.logError(error)
      }
  }

  reconnect() {
    this.reconnectAttempts++
    this.connect()
  }

  sendMessage(message, msgName = '') {
    // console.log('WebSocket connection state:', this.ws?.readyState)
    // console.log('Current message queue:', this.messageQueue.length)
    return new Promise((resolve, reject) => {
      message.requestID = this.genReqId() 
      message.timestamp = Date.now()

      if (this.token) {
        message.authToken = this.token
      }
      
      if (msgName !== '') {
        console.log('发送请求协议【%s】, requestData=%o', msgName, message)
      }

      logger.logRequest({
        url: 'WebSocket',
        method: 'SEND',
        data: message
      })

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        // 定义一个包装后的 resolve 函数，用于打印返回值数据结构
        const wrappedResolve = (response) => {
          if (msgName !== '') {
            console.log('收到回复协议【%s】, response=%o', msgName, response)
          }
          
          if (response?.status === ERR_CODE.NOT_LOGIN) {
            if (confirm('请先登录系统，点击确定跳转到登录页')) {
              window.location.href = '/?relogin=true'
            }
          }
          resolve(response)
        };
        
        this.messageCallbacks.set(message.requestID, wrappedResolve)
        this.ws.send(JSON.stringify(message))
      } else {
        // 定义一个包装后的 resolve 函数，用于打印返回值数据结构
        const wrappedResolve = (response) => {
          if (msgName !== '') {
            console.log('收到回复协议【%s】, response=%o', msgName, response)
          }
          resolve(response)
        };
        
        this.messageQueue.push({ message, resolve: wrappedResolve, reject })
        if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
          this.connect()
        }
      }
    })
  }

  processMessageQueue() {
    while (this.messageQueue.length > 0) {
      const { message, resolve, reject } = this.messageQueue.shift()
      this.sendMessage(message).then(resolve).catch(reject)
    }
  }

  close() {
    if (this.ws) {
      this.ws.close()
    }
  }
}

export const wsManager = new WebSocketManager()