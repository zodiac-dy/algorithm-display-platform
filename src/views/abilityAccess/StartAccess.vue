<script setup>
import { ref, onMounted, computed, onBeforeUnmount } from 'vue'

const accessResult = ref(null) // 初始化ref为null

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

// 确保sessionStorage读取失败时保持null
onMounted(() => {
  const storedResult = sessionStorage.getItem('accessResult')
  if (storedResult) {
    try {
      const parsed = JSON.parse(storedResult)
      accessResult.value = parsed ? parsed : null
    } catch (e) {
      // console.error('解析评估结果失败:', e)
      accessResult.value = null
    }
  }
})
import { useRouter } from 'vue-router'
import { wsManager } from '../../utils/websocket'
import { ElMessage, ElMessageBox } from 'element-plus'
// 路由
const router = useRouter()
// 返回主页
const goToHome = () => {
  router.push('/')
}

let currentAccessStatus = sessionStorage.getItem('currentAccessStatus ') //notask无任务 accessing评估中 finished已完成

let noTaskNum = 0;
// 进度条数据
const progress = ref(0)
const loading = ref(false)

// 全选状态
const selectAll = ref(false)


const showPictureArea = ref(false)

// 缩略图数据
const thumbnails = ref([])

// 弹窗相关状态
const dialogVisible = ref(false)
const currentImageUrl = ref('')

// 显示大图
const showOriginalImage = (imageUrl) => {
  currentImageUrl.value = imageUrl
  dialogVisible.value = true
}

const reAccess = async () => {
  try {
    await ElMessageBox.confirm('是否放弃本次评估结果，重新进行评估？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    currentAccessStatus = 'notask'
    sessionStorage.setItem('currentAccessStatus', currentAccessStatus)
    sessionStorage.removeItem('accessResult')
    
    ElMessage.success('已重置评估状态')

    router.push('/ability-access')
  } catch (error) {
    console.log('评估操作错误', error)
  }
}

// 监听推理心跳更新进度
const handleAccessHeartbeat = (data) => {
  console.log('收到评估心跳', data)
  if (data.params.percent === -1) {
    loading.value = true
    return
  }
  loading.value = false
  progress.value = data.params.percent * 100
  
  currentAccessStatus = data.params.status
  
  if (data.params.status === 'notask') {
    currentAccessStatus = 'finished'
    progress.value = 100
    accessResult.value = data.params.result // 保存评估结果数据
    sessionStorage.setItem('accessResult', JSON.stringify(accessResult.value)) // 存入sessionStorage
    
    if (wsManager.ws) {
      wsManager.ws.removeEventListener('message', handleAccessHeartbeat)
    }
  } 
  sessionStorage.setItem('currentAccessStatus', currentAccessStatus)
  console.log("currentAccessStatus: ", currentAccessStatus)
}

// const handleEvaluationResult = (data) => {
//   console.log('收到评估结果', data)
//   if (data.operation === 'val_finish') {
//     const { score, rankList } = data.params
    
//     // 处理排行榜数据
//     const tableData = rankList.map(item => ({
//       weightName: item.weightName,
//       accountName: item.accountName,
//       score: item.score
//     }))
    
//     // 更新UI显示评估结果
//     evaluationScore.value = score
//     rankingList.value = tableData
//     showResultTable.value = true
//   }
// }



onMounted(async () => {
  const storedResult = sessionStorage.getItem('accessResult')
  if (storedResult && currentAccessStatus !== 'notask') {
    accessResult.value = JSON.parse(storedResult)
  }
  // 从sessionStorage恢复thumbnails数据
  currentAccessStatus = sessionStorage.getItem('currentAccessStatus')
  console.log("onMounted currentAccessStatus: ", currentAccessStatus)
  if (currentAccessStatus === 'finished') {
    progress.value = 100
  }
  const savedThumbnails = sessionStorage.getItem('thumbnails')
  console.log("savedThumbnails: ", savedThumbnails)
  if (savedThumbnails) {
    thumbnails.value = JSON.parse(savedThumbnails)
    showPictureArea.value = thumbnails.value.length > 0
  }
  
  // 确保WebSocket连接已建立
  if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
    await wsManager.connect()
  }
  
  // 注册心跳监听与评估结果监听
  wsManager.ws.addEventListener('message', (event) => {
    const data = JSON.parse(event.data)
    if (data.operation === 'valheartbeat') {
      handleAccessHeartbeat(data)
    } 
  })
  updateTime()
  setInterval(updateTime, 1000)
  console.log("thumbnails.value", thumbnails.value)
})

onBeforeUnmount(() => {
  
  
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
//   initCharts()
  // 模拟数据更新
//   setInterval(updateData, 1000)
  updateTime()
  // 每秒更新一次时间
  setInterval(updateTime, 1000)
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
        <div class="progress-section">
          <div class="progress-bar">
            <div class="progress" :style="{ width: progress + '%' }"></div>
          </div>
          <div class="progress-text">{{ Math.round(progress) }}%</div>
        </div>
        
        <!--评估结果-->
        <div class="access-result" v-if="accessResult" style="background: #f8f9fa; border-radius: 8px; padding: 16px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin: 15px auto 0; max-width: 1000px;">
          <div class="total-score" v-if="accessResult?.score !== undefined" style="font-size: 18px; font-weight: bold; color: #2c3e50; margin-bottom: 12px;">本次综合评分为: {{ accessResult?.score.toFixed(2) }} 分</div>
          <table class="rank-table" v-if="(accessResult?.rankList?.length || 0) > 0" style="width: 100%; border-collapse: collapse; background: white; border-radius: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); table-layout: fixed;">
            <thead>
              <tr style="font-weight: bold; color: #4a4a4a;">
                <th style="text-align: left; padding: 12px;">智能体名称</th>
                <th style="text-align: left; padding: 12px;">创建用户</th>
                <th style="text-align: left; padding: 12px;">分数</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in (accessResult?.rankList || [])" :key="index + item.weightName + item.accountName" style="border-top: 1px solid #f0f0f0;">
                <td style="padding: 12px;">{{ item.weightName }}</td>
                <td style="padding: 12px;">{{ item.accountName }}</td>
                <td style="padding: 12px;"><span v-if="item?.score !== undefined">{{ item.score }} 分</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <!-- 导出按钮 -->
        <!--暂时隐藏导出按钮-->
        <!-- <div class="export-button">
          <button @click="exportImages">导出</button>
        </div> -->
        <div class="reAccess-button">
          <el-button @click="reAccess" :disabled="currentAccessStatus !== 'finished'">重新开始评估</el-button>
        </div>
        
      </div>
    </div>
  </div>
</template>

<style scoped>

.progress-section {
  margin: 0 auto 20px;
  width: 40%;
  display: flex;
  align-items: center;
}

.progress-bar {
  width: 40%;
  height: 20px;
  background-color: #f0f0f0;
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

.reAccess-button,
.export-button {
  margin-top: 20px;
  text-align: center;
}
.reAccess-button button,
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

/* 大图弹窗样式 */
.image-dialog {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.8);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.dialog-content {
  max-width: 90%;
  max-height: 90%;
}

.dialog-content img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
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

.access-result {
  background: #f8f9fa;
  border-radius: 8px; 
  padding: 16px; 
  box-shadow: 0 2px 4px rgba(0,0,0,0.1); 
  margin-top: 15px;
  width: 60%;
}
</style>