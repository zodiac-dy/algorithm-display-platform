<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import * as echarts from 'echarts'
// 路由
const router = useRouter()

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
// 模拟训练进度数据
const trainingProgress = ref(0)
const trainingInfo = ref({
  algorithm: '目标识别检测算法',
  dataset: '航行器数据集',
  weights: '预训练权重文件',
})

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
  const totalLossChart = echarts.init(document.getElementById('totalLossChart'))
  const totalLossOption = {
    title: { text: '总损失' },
    xAxis: { type: 'value', name: '迭代次数' },
    yAxis: { type: 'value', name: '损失值' },
    series: [{
      data: totalLossData.value,
      type: 'line',
      lineStyle: { color: '#ff0000' }
    }]
  }
  totalLossChart.setOption(totalLossOption)

  // 分损失图表
  subLossData.value.forEach((loss, index) => {
    const chart = echarts.init(document.getElementById(`subLossChart${index}`))
    const option = {
      title: { text: loss.name },
      xAxis: { type: 'value', name: '迭代次数' },
      yAxis: { type: 'value', name: '损失值' },
      series: [{
        data: loss.data,
        type: 'line',
        lineStyle: { color: '#ff1493' }
      }]
    }
    chart.setOption(option)
  })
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

// 确认完成
const handleConfirm = () => {
  if (confirm('确认完成以后，进入任务列表可查看详细信息')) {
    router.push('/model-training')
  }
}
// 返回主页
const goToHome = () => {
  router.push('/')
}
onMounted(() => {
  initCharts()
  // 模拟数据更新
  setInterval(updateData, 1000)
})
</script>

<template>
  <div class="model-training-container">
    <!--  -->
    
    <!-- 主内容区域 -->
    <div class="main-content">
      <!-- 顶部栏 -->
      <div class="top-bar">
        <div class="system-name">算籌平台系統</div>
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
          <span class="username">用户：XXXX</span>
        </div>
      </div>
      
      <!-- 内容区域 -->
      <div class="content-area">
        
        <!-- 训练进度 -->
        
        <div class="progress-section">
            <div class="progress-bar">
                <div class="progress" :style="{ width: trainingProgress + '%' }">
                {{ trainingProgress }}%
                </div>
            </div>
        </div>
        <!-- 基本信息 -->
        <div class="info-section">
            <div class="info-item">
                <span class="label">算法：</span>
                <span class="value">{{ trainingInfo.algorithm }}</span>
            </div>
        <div class="info-item">
            <span class="label">数据集：</span>
            <span class="value">{{ trainingInfo.dataset }}</span>
        </div>
            <div class="info-item">
                <span class="label">权重集：</span>
                <span class="value">{{ trainingInfo.weights }}</span>
            </div>
        </div>

        <!-- 损失函数图表 -->
        <div class="charts-section">
            <div id="totalLossChart" class="chart"></div>
            <div v-for="(loss, index) in subLossData" :key="index"
                :id="`subLossChart${index}`" class="chart">
            </div>
        </div>

        <!-- 确认完成按钮 -->
        <div class="confirm-button" @click="handleConfirm">
            确认完成
        </div>
        
      </div>
    </div>
  </div>
</template>

<style scoped>

.progress-section {
  margin-bottom: 20px;
}

.progress-bar {
  width: 100%;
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


/* 主内容区域样式 */
.progress-section {
  margin-bottom: 20px;
}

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
  grid-template-columns: repeat(2, 1fr);
  gap: 20px;
  margin-bottom: 20px;
}

.chart {
  height: 300px;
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


</style>