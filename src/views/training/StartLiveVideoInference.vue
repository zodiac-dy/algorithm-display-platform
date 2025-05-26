<script setup>
import { ref, onMounted, computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { wsManager } from '../../utils/websocket'
import { ElMessage, ElMessageBox } from 'element-plus'

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称
let ip = sessionStorage.getItem('ip')
// 路由
const router = useRouter()
// 返回主页
const goToHome = () => {
  router.push('/')
}
// 进度条数据
const progress = ref(0)
const loading = ref(true) // 初始化为加载状态
// 视频流
const liveVideoGateway = ref('noTask');
const ip = ref('');
const liveVideoPort = ref('');
const weightID = ref('')
const loadConfig = async () => {
  try {
    const response = await fetch('/config.xml');
    const xmlText = await response.text();
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
    ip.value = xmlDoc.querySelector('ip').textContent;
    liveVideoPort.value = xmlDoc.querySelector('liveVideoPort').textContent;
    liveVideoGateway.value = sessionStorage.getItem('liveVideoGateway');
    weightID.value = sessionStorage.getItem('weightID')
  } catch (error) {
    console.error('加载配置文件失败:', error);
    ip.value = 'localhost'; // 默认值防止崩溃
    liveVideoPort.value = '8000';
  }
};


let currentInferenceStatus = 'notask' //notask无任务 inferencing推理中 finished已完成

let noTaskNum = 0;
// 全选状态
const selectAll = ref(false)


const showPictureArea = ref(false)

// 视频路径数据
const thumbnails = ref([])

// 监听推理心跳更新进度
const handleInferenceHeartbeat = (data) => {
  console.log('收到推理心跳', data)
  sessionStorage.setItem('videoOrPhotos', 'video')
  if (data.params.percent === -1) {
    loading.value = true
    return
  }
  // console.log('收到推a.ding.value = true
  //   return
  // }
  loading.value = false
  progress.value = data.params.percent * 100
  // console.log("percent: ", data.params.percent)
  // 处理推理完成状态
  // console.log("noTaskNum: ", noTaskNum)
  if (data.params.status === 'notask' && noTaskNum < 3) {
    currentInferenceStatus = 'finished'
    noTaskNum++;
    progress.value = 100
    const result = data.params.result
    const baseUrl = `http://${ip}:${result.thumbnail.port}${result.thumbnail.gateway_video}`
    
    // 更新视频数据
    thumbnails.value = result.thumbnail.filelist.map(file => ({
      id: file.name,
      name: file.name,
      src: `${baseUrl}/${file.thumb}`,
      original: `${baseUrl}?file=${file.original_rel}`,
      selected: false
    }))
    console.log("thumbnails.value: ", thumbnails.value)
    sessionStorage.setItem('thumbnails', JSON.stringify(thumbnails.value))
    
    // 设置视频播放路径
    if(thumbnails.value.length === 1) {
      console.log("thumbnails.value[0].original: ", thumbnails.value[0].original)
      var videoPlayer = document.getElementById('videoPlayer');
      
      videoPlayer.src = thumbnails.value[0].original;
    }
    
  } else if (data.params.status === 'inferencing') {
    noTaskNum = 0
    currentInferenceStatus = 'inferencing'
  }
  sessionStorage.setItem('currentInferenceStatus', currentInferenceStatus)
}

const reInference = async () => {
  try {
    await ElMessageBox.confirm('是否放弃本次推理结果，重新进行推理？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    currentInferenceStatus = 'notask'
    sessionStorage.setItem('currentInferenceStatus', currentInferenceStatus)
    sessionStorage.removeItem('thumbnails')
    sessionStorage.removeItem('videoOrPhotos')
    
    ElMessage.success('已重置推理状态')

    router.push('/inference-demo')
  } catch (error) {
    console.log('用户取消重新推理')
  }
}

onMounted(async () => {
  // 确保WebSocket连接已建立
  if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
    await wsManager.connect()
  }
  
  // 注册心跳监听
  wsManager.ws.addEventListener('message', (event) => {
    const data = JSON.parse(event.data)
    if (data.operation === 'inferenceheartbeat') {
      handleInferenceHeartbeat(data)
    }
  })
  updateTime()
  setInterval(updateTime, 1000)

  // // 打印视频请求的src
  // const videoSrc = `http://${this.ip}:${this.liveVideoPort}/${this.liveVideoGateway}/${this.weightID}`
  // console.log('视频请求的src:', videoSrc)

})

onBeforeUnmount(() => {
  // 移除心跳监听
  if (wsManager.ws) {
    wsManager.ws.removeEventListener('message', handleInferenceHeartbeat)
  }
})
const goToModelTraining = () => {
  router.push('/model-training')
}
const goToInferenceDemo = () => {
  router.push('/inference-demo')
}

// 获取当前时间
const currentTime = ref('')

// 更新时间的函数
const updateTime = () => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = String(now.getSeconds()).padStart(2, '0')
  currentTime.value = `${year}年${month}月${day}日 ${hours}:${minutes}:${seconds}`
}

// 按钮状态
const buttonStates = ref({
  modelTraining: 'normal',
  inferenceDemo: 'normal',
  home: '正常',
  user: '正常',
  nextStep: 'normal',
  prevStep: 'normal',
  startTrain: 'normal'
})

// 视频加载完成处理
const handleVideoLoad = () => {
  loading.value = false;
}

// 视频加载失败处理
const handleVideoError = () => {
  console.error('视频加载失败');
  loading.value = false;
}

// 鼠标事件处理
const handleMouseEnter = (button) => {
  buttonStates.value[button] = '悬浮'
}

const handleMouseLeave = (button) => {
  buttonStates.value[button] = '正常'
}

const handleMouseDown = (button) => {
  buttonStates.value[button] = '点击'
}

const handleMouseUp = (button) => {
  buttonStates.value[button] = '悬浮'
}

onMounted(() => {

  ip = sessionStorage.getItem('ip')
  loadConfig();
//   initCharts()
  // 模拟数据更新
//   setInterval(updateData, 1000)
  updateTime()
  // 每秒更新一次时间
  setInterval(updateTime, 1000)

  // 打印视频请求的src after loadConfig completes
  loadConfig().then(() => {
    const videoSrc = `http://${ip.value}:${liveVideoPort.value}${liveVideoGateway.value}/${weightID.value}`
    console.log('视频请求的src:', videoSrc)
  }).catch(err => {
    console.error('Failed to load config:', err)
  })
})
</script>

<template>
  <div class="model-training-container" v-loading="loading">
    <!-- 主内容区域 -->
    <div class="main-content">
      <!-- 顶部栏 -->
      <div class="top-bar">
        <div class="system-name" style="margin-left: 20px;">{{ systemName }}</div>
        <div class="home-button"
             @mouseenter="handleMouseEnter('home')"
             @mouseleave="handleMouseLeave('home')"
             @mousedown="handleMouseDown('home')"
             @mouseup="handleMouseUp('home')"
             @click="goToHome">
          <img :src="`/pic/dataManagement/首页-${buttonStates.home}.png`" alt="首页">
        </div>
        <div class="current-time">{{ currentTime }}</div>
        <div class="user-info">
          <div class="user-button"
               @mouseenter="handleMouseEnter('user')"
               @mouseleave="handleMouseLeave('user')"
               @mousedown="handleMouseDown('user')"
               @mouseup="handleMouseUp('user')">
            <img :src="`/pic/dataManagement/用户-${buttonStates.user}.png`" alt="用户">
          </div>
          <span class="username">用户：admin</span>
        </div>
      </div>
      
      <!-- 内容区域 -->
      <div class="content-area">
        <!-- 进度条 -->
        <!-- <div class="progress-section">
          <div class="progress-bar">
            <div class="progress" :style="{ width: progress + '%' }"></div>
          </div>
          <div class="progress-text">{{ progress }}%</div>
        </div> -->
        
        <!-- 缩略图区域 -->
        <!-- <div class="thumbnail-area" v-if="showPictureArea">
          <div class="select-all">
            <input type="checkbox" id="selectAll" v-model="selectAll">
            <label for="selectAll">全选</label>
          </div> -->
          
          <!-- <div class="thumbnails">
            <div class="thumbnail-item" v-for="(item, index) in thumbnails" :key="index">
              <input type="checkbox" :id="'thumb' + index" v-model="item.selected">
              <label :for="'thumb' + index">
                <img :src="item.src" :alt="'缩略图' + index">
              </label>
            </div>
          </div> -->
        <!-- </div> -->

          <!-- <div class="video-area" v-if="!showPictureArea">
            <video id="videoPlayer" controls width="100%" style="max-width: 800px; margin: 0 auto; display: block;">
          </video> -->
          <img id="liveVideo" :src="`http://${ip}:${liveVideoPort}${liveVideoGateway}/${weightID}`" @load="handleVideoLoad" @error="handleVideoError" />
        </div>
        <!-- 导出按钮 -->
        <!-- <div class="export-button">
          <button @click="exportImages">导出</button>
        </div> -->
        <!-- <div class="reinference-button">
          <el-button @click="reInference" :disabled="currentInferenceStatus !== 'finished'">重新开始推理</el-button>
        </div> -->
      </div>
    </div>
  
</template>

<style scoped>


.progress-bar {
  width: 40%;
  height: 20px;
  background-color: #f0f0f0a0;
  border-radius: 10px;
  overflow: hidden;
}
.model-training-container {
  display: flex;
  width: 100%;
  height: 100vh;
  background-color: #f0f2f5;
}

.sidebar {
  width: 80px;
  background-color: #4a6baf;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 20px;
}

.logo img {
  width: 60px;
  height: auto;
}

.nav-buttons {
  margin-top: 20px;
}

.nav-button {
  margin-bottom: 10px;
  cursor: pointer;
}

.nav-button img {
  width: 60px;
  height: auto;
}
/* .sidebar-button {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 20px;
  cursor: pointer;
  color: white;
} */

/* .sidebar-button img {
  width: 40px;
  height: 40px;
  margin-bottom: 5px;
} */


.progress-section {
  margin: 0 auto 20px;
  width: 40%;
  display: flex;
  align-items: center;
}

.progress-bar {
  flex: 1;
  height: 20px;
  background-color: #f0f0f0;
  border-radius: 10px;
  overflow: hidden;
}

.progress {
  height: 100%;
  background-color: #4CAF50;
  transition: width 0.3s;
}

.progress-text {
  margin-left: 10px;
  min-width: 50px;
}

.thumbnail-area {
  margin: 20px 0;
  border: 1px solid #ddd;
  padding: 10px;
  border-radius: 5px;
}

.select-all {
  margin-bottom: 10px;
}

.thumbnails {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
}

.thumbnail-item {
  position: relative;
}

.thumbnail-item img {
  width: 100%;
  height: auto;
  border: 1px solid #ddd;
  border-radius: 3px;
}

.reinference-button,
.export-button {
  margin-top: 20px;
  text-align: center;
}
.reinference-button button,
.export-button button {
  padding: 8px 20px;
  background-color: #4a6baf;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.export-button button:hover {
  background-color: #3a5a9f;
}
.info-section {
  margin-bottom: 20px;
  padding: 15px;
  background-color: #f8f9fa;
  border-radius: 5px;
}

.info-item {
  margin-bottom: 10px;
}

.label {
  font-weight: bold;
  margin-right: 10px;
}


.confirm-button {
  width: 120px;
  height: 40px;
  line-height: 40px;
  text-align: center;
  background-color: #1890ff;
  color: white;
  border-radius: 5px;
  cursor: pointer;
  margin: 0 auto;
}

.confirm-button:hover {
  background-color: #40a9ff;
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
}



/* 内容区域样式 */
.content-area {
  flex: 1;
  padding: 20px;
  overflow-y: auto;
  position: relative;
}

/* 标题区域样式 */
.title-area {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.title {
  display: flex;
  align-items: center;
}

.title img {
  width: 30px;
  height: 30px;
  margin-right: 10px;
}

.title span {
  font-size: 18px;
  font-weight: bold;
}

.top-bar {
  height: 60px;
  background-color: white;
  display: flex;
  align-items: center;
  padding: 12px 20px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.system-name {
  font-size: 20px;
  font-weight: bold;
  color: #333;
}

.home-button {
  margin-left: 20px;
  cursor: pointer;
}

.current-time {
  margin-left: auto;
  color: #666;
}

.user-info {
  display: flex;
  align-items: center;
  margin-left: 20px;
}

.user-button {
  cursor: pointer;
  margin-right: 10px;
}

.username {
  color: #333;
}
</style>