/************************************
 * filename: common.js
 * author: yuantianyu 
 * create_time: 2025-06-05
 * desc: 封装项目通用工具函数
 ************************************/

// 格式化文件大小
export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// 更新当前时间
export const updateTime = (currentTimeRef) => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = String(now.getSeconds()).padStart(2, '0')
  currentTimeRef.value = `${year}年${month}月${day}日 ${hours}:${minutes}:${seconds}`
  // console.log('currentTime=', currentTimeRef.value)
}
