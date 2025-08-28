<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import * as echarts from 'echarts'
import { wsManager } from '../../utils/websocket'
import { ElMessage, ElMessageBox} from 'element-plus'
import debounce from 'lodash.debounce'
import { ERR_CODE } from '../../utils/constants.js'

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称
let noTaskCount = 0 // 无任务计数器
let hasPreTrainError = false 
let hasTrainError = false 

// 路由
const router = useRouter()

// Web Worker
const worker = ref(null)

const loading = ref(false)
const isPreTrainProcessVisible = ref(false)
const preTrainStage = ref('')
const preTrainProcess = ref(0)

// 获取当前时间
const currentTime = ref('')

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

// 训练状态和进度数据
const trainingProgress = ref(0)

const MAX_HISTORY_LENGTH = 100000000 // 最大历史数据长度
const lossData = ref([]) // 损失数据
const historyData = ref([]) // 历史数据队列
let heartbeatInterval = null // 心跳定时器
const epoch = ref(0)

// 模拟损失函数数据
const totalLossData = ref([])
const subLossData = ref([
  { name: '分损失1', data: [] },
  { name: '分损失2', data: [] },
  { name: '分损失3', data: [] }
])

// 初始化图表
const initCharts = () => {
  // 总损失图表
  let totalLossChart = echarts.getInstanceByDom(document.getElementById('totalLossChart'))
  if (!totalLossChart) {
    totalLossChart = echarts.init(document.getElementById('totalLossChart'), {
      passive: true,
      useCoarsePointer: true,
      usePointerSize: true
    })
  }
  const totalLossOption = {
    title: { text: '总损失' },
    tooltip: {
      trigger: 'axis',
      formatter: function(params) {
        return `迭代次数: ${params[0].axisValue}<br/>损失值: ${params[0].value[1].toFixed(6)}`;
      }
    },
    xAxis: { 
      type: 'value', 
      name: '迭代次数',
      min: 0,
      max: data => {
        const maxIter = Math.max(...lossData.value.map(item => item.iteration))
        return maxIter > 10 ? maxIter : 10
      }
    },
    yAxis: { 
      type: 'value', 
      name: '损失值',
      min: 0,
      max: data => {
        const maxLoss = Math.max(...lossData.value.filter(item => item.loss !== undefined && item.loss !== null).map(item => item.loss))
        return maxLoss> 1 ? Math.ceil(maxLoss): 1
      }
    },
    series: [{
      data: lossData.value.map(item => [item.iteration, item.loss]),
      type: 'line',
      lineStyle: { color: '#ff0000' },
      smooth: true,
      showSymbol: false,
      connectNulls:true
    }]
  }

  // 修改setOption调用为防抖版本
  const debouncedSetOption = debounce((chart, option) => {
    chart.setOption(option, true)
  }, 300) // 300ms防抖

  requestAnimationFrame(() => {
    debouncedSetOption(totalLossChart, totalLossOption)
  })

  // // 分损失图表
  // subLossData.value.forEach((loss, index) => {
  //   // const chart = echarts.init(document.getElementById(`subLossChart${index}`))
  //   const option = {
  //     title: { text: loss.name },
  //     xAxis: { type: 'value', name: '迭代次数' },
  //     yAxis: { type: 'value', name: '损失值' },
  //     series: [{
  //       data: loss.data,
  //       type: 'line',
  //       lineStyle: { color: '#ff1493' }
  //     }]
  //   }
  //   chart.setOption(option)
  // })
}

// 模拟更新数据
const updateData = () => {
  if (trainingProgress.value < 100) {
    trainingProgress.value += 1
    
    // 更新损失数据
    totalLossData.value.push([totalLossData.value.length, Math.random() * 0.5 + 1])
    subLossData.value.forEach(loss => {
      loss.data.push([loss.data.length, Math.random() * 0.5 + 1])
    })
    
    // 更新图表
    initCharts()
  }
}

// 停止训练 
const handleStopTrain = async () => {
  if (epoch.value < 3) {
    ElMessage.error('训练轮次过少，请稍后尝试')
    return
  }

  const requestData = {
    operation: 'stop_train',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: {},
  }
  
  const response = await wsManager.sendMessage(requestData, "终止训练")
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error("终止训练失败：", response.params.status)
    return    
  }
  ElMessageBox.alert(
    `已终止训练，点击确定跳转到训练设置页面`,
    '',
    {
      confirmButtonText: '确定',
      showClose: false
    }
  ).then(() => {
    router.push('/model-training')
  })
}

const handleConfirm = async () => {
  const requestData = {
    operation: 'confirm_training',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: {},
  }
  
  const response = await wsManager.sendMessage(requestData, "确认训练结果")
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error("确认训练结果：", response.params.status)
    return    
  }

  if (confirm('确认完成以后，进入任务列表可查看详细信息')) {
    router.push('/model-training')
  }
  historyData.value = [] // 清空历史数据
  lossData.value = [] // 清空损失数据
  sessionStorage.removeItem('trainingHistory') // 清除sessionStorage中的历史数据
}

// 返回主页
const goToHome = () => {
  router.push('/')
}

// 处理训练心跳响应
const handlePreTrainHeartbeat = async (response) => {
  const { params } = response
  if (params.status === 'error') {
    if (!hasPreTrainError) {
      hasPreTrainError = true 
      let boxAttr = { confirmButtonText: '确定', showClose: false}
      ElMessageBox.alert('预训练过程出错，点击确定返回训练首页', '', boxAttr).then(() => {
        hasTrainError = false 
        router.push('/model-training')
      })
    }  
  } else if (params.status === "running") {
    isPreTrainProcessVisible.value = true 
    preTrainStage.value = params.stage 
    preTrainProcess.value = params.percent.toFixed(2)
  } else if (params.status === "finish") {
    isPreTrainProcessVisible.value = false 
  }
}

// 处理训练心跳响应
const handleTrainHeartbeat = async (response) => {
  if (noTaskCount >= 5) {
    return // 超过5次无任务，不再处理
  }

  const { params } = response
  if (params.status === 'error') {
    if (!hasTrainError) {
      hasTrainError = true 
      let boxAttr = { confirmButtonText: '确定', showClose: false}
      ElMessageBox.alert('训练过程出错，点击确定返回训练首页', '', boxAttr).then(async () => {
        const requestData = {
          operation: 'confirm_training',
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || '',
          params: {},
        }
        
        const response = await wsManager.sendMessage(requestData, "确认训练错误")
        if (response.status !== ERR_CODE.SUCCESS) {
          ElMessage.error("确认训练错误：", response.params.status)
        }

        hasTrainError = false 
        router.push('/model-training')
      })
    }  
    return
  } 

  if (params.status === 'notask') {
    // 清除定时器和事件监听
    if (wsManager.ws) {
      wsManager.ws.removeEventListener('message', postMessage)
    }
    trainingProgress.value = 100
    return
  }

  // 特殊处理：当状态为notask时，进度设为100%
  if (params.status === 'unconfirmed' && noTaskCount < 5) {
    noTaskCount++
    // 清除定时器和事件监听
    if (wsManager.ws) {
      wsManager.ws.removeEventListener('message', postMessage)
    }
    trainingProgress.value = 100
    return
  } else if (params.status !== 'notask') {
    if (typeof params.percent === 'number') {
      trainingProgress.value = params.percent * 100;
    }
    noTaskCount = 0 // 重置计数器
  }

  if (params.loss !== -1) {
    initCharts()
    //页面取消loading状态
    loading.value = false
    // 更新损失数据
    const newData = {
      iteration: lossData.value.length,
      loss: params.loss
    }
    lossData.value.push(newData)

    // 保存到历史数据队列
    historyData.value.push(newData)
    if (historyData.value.length > MAX_HISTORY_LENGTH) {
      historyData.value.shift()
    }
  } else {
    // 如果没有新的损失数据，不更新图表
    loading.value = true
  }

  epoch.value = params.epoch
  
  // 保存到sessionStorage
  sessionStorage.setItem('trainingHistory', JSON.stringify(historyData.value))
}

// 添加WebSocket消息监听
const messageHandler = (response) => {
  console.log('收到心跳消息2:', response) 
  if (response.operation === 'pretrainheartbeat') {
    handlePreTrainHeartbeat(response)
  } else if (response.operation === 'trainheartbeat') {
    handleTrainHeartbeat(response)
  }
}

// 添加WebSocket消息监听, 将消息转发给Worker处理
const postMessage = (event) => {
  const response = JSON.parse(event.data)
  console.log('收到心跳消息1:', response) 
  worker.value.postMessage(response)
}

// 初始化WebSocket连接
const initWebSocket = async () => {
  try {
    // 创建Web Worker
    worker.value = new Worker(new URL('../../workers/heartbeatWorker.js', import.meta.url))
    
    // 监听Worker消息
    worker.value.onmessage = messageHandler 
    
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    
    wsManager.ws.addEventListener('message', postMessage)
    
    // 开始心跳监听
    heartbeatInterval = setInterval(() => {
      if (wsManager.ws && wsManager.ws.readyState === WebSocket.OPEN) {
        wsManager.ws.send(JSON.stringify({
          operation: 'trainheartbeat'
        }))
      }
    }, 5000) // 每5秒发送一次心跳
    
  } catch (error) {
    console.error('WebSocket连接失败:', error)
    ElMessage.error('训练状态监控连接失败')
  }
}

onMounted(() => {
  // 从sessionStorage加载历史数据
  const savedHistory = sessionStorage.getItem('trainingHistory')
  if (savedHistory) {
    historyData.value = JSON.parse(savedHistory)
    lossData.value = [...historyData.value]
  }
  
  initCharts()
  initWebSocket()
})

onBeforeUnmount(() => {
  // 清理定时器和事件监听
  if (heartbeatInterval) clearInterval(heartbeatInterval)
  if (wsManager.ws) {
    wsManager.ws.removeEventListener('message', postMessage)
  }
  
  // 清理Worker
  if (worker.value) {
    worker.value.terminate()
  }
  
  // 清理图表实例
  const totalLossChart = echarts.getInstanceByDom(document.getElementById('totalLossChart'))
  if (totalLossChart) {
    totalLossChart.dispose()
  }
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
        <!-- 训练进度 -->
        <div class="progress-section">
            <div class="progress-bar">
                <div class="progress" :style="{ width: trainingProgress + '%' }">
                  {{ trainingProgress.toFixed(2) }}%
                </div>
            </div>
        </div>
        <!-- 基本信息 （暂时不显示）-->
        <!-- <div class="info-section">
            <div class="info-item">
                <span class="label">算法：</span>
                <span class="value">{{ trainingInfo.algorithm }}</span>
            </div>
        <div class="info-item">
            <span class="label">数据集：</span>
            <span class="value">{{ trainingInfo.dataset }}</span>
        </div>
            <div class="info-item">
                <span class="label">智能体集：</span>
                <span class="value">{{ trainingInfo.weights }}</span>
            </div>
        </div> -->

        <!-- 损失函数图表 -->
        <div class="charts-section">
            <div id="totalLossChart" class="chart"></div>
            <!-- <div v-for="(loss, index) in subLossData" :key="index"
                :id="`subLossChart${index}`" class="chart">
            </div> -->
        </div>

        <div class="button-group" style="display: flex; gap: 10px; justify-content: center;">
          <div class="confirm-button" @click="handleStopTrain" :style="{ opacity: epoch > 2 ? 1 : 0.5, cursor: epoch > 2 ? 'pointer' : 'not-allowed' }" :disabled="epoch <= 2">
              停止训练 
          </div>
          <div class="confirm-button" @click="handleConfirm">
              确认完成
          </div>
        </div>
      </div>

      <el-dialog v-model="isPreTrainProcessVisible" class="tip-dialog" :show-close="false" :close-on-click-modal="false">
        <p>预训练准备中</p>
        <p>当前阶段：{{ preTrainStage }}</p>
        <el-progress :percentage="preTrainProcess"/>
      </el-dialog>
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
  /* width: 40%; */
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
  width: 100%;
  height: 20px;
  background-color: #f0f0f0;
  border-radius: 10px;
  overflow: hidden;
}

.progress {
  height: 100%;
  background-color: #4CAF50;
  color: white;
  text-align: center;
  line-height: 20px;
  transition: width 0.3s ease;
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

.charts-section {
  display: grid;
  /* grid-template-columns: repeat(2, 1fr); */
  gap: 20px;
  margin-bottom: 20px;
  height: 70%;
}

.chart {
  height: 100%;
  width: 100%;
  background-color: white;
  border-radius: 5px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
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

.totalLossChart {
  height: 800px;
}

.tip-dialog {
  width: 50%;
}

.tip-dialog .el-dialog__body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 150px;
}

</style>