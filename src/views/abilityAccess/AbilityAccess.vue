<script setup>
import { ref, onMounted, computed, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
// import { logger } from '../utils/logger'
import { wsManager } from '../../utils/websocket'
import * as Common from '../../utils/common.js'
import { ERR_CODE } from '../../utils/constants.js'
  
let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

// 路由
const router = useRouter()

const currentStep = ref(1)

// 算法列表
const algorithmList = ref([])
let algorithmID = ref('')
const selectedWeight = ref('')

// 选中的算法
const selectedAlgorithm = ref('')

const showSchemeSelection = ref(false)

// 用户列表
const userList = ref([])

// 智能体相关数据
const weightCreator = ref('')
const timeSort = ref('latest')
const weightList = ref([])
let weightID = ref('')

// 智能体说明
const algorithmScene = ref('')

// 权重设置相关
const weightType = ref('')
const weightOptions = [
  { value: 'preset', label: '预设权重' },
  { value: 'user', label: '用户创建权重',
    children: [
      { value: 'completed', label: '已完成' },
      { value: 'incompleted', label: '未完成' }
    ]
  },
];

// 构建权重请求数据 
const genWeightListRequest = () => {
  const algorithmId = algorithmList.value.find(item => item.name === selectedAlgorithm.value)?.id
  if (!algorithmId) {
    ElMessage.error('未找到对应的算法ID')
    return
  }
 
  return {
    operation: 'get_algo_weightlist',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: {
      algorithmID: algorithmId,
      type: '',
      timeSort: timeSort.value === '时间正序' ? 'oldest' : 'latest',
      accountID: weightCreator.value ? userList.value.find(u => u.name === weightCreator.value)?.uid || '' : ''
    }
  }
};

// 更新权重列表
const updateWeightList = (response) => {
  weightList.value = response.params.weightList.map(item => ({
    id: item.id,
    name: item.name,
    date: item.date,
    score: item.score,
    creator: item.creator || item.name.split('_')[0],
    isPrivate: item.isPrivate || false
  }))
}

const getAlgoWeightlist = async () => {
  if (!selectedAlgorithm.value) {
    return
  }
  
  try {
    const algorithmId = algorithmList.value.find(item => item.name === selectedAlgorithm.value)?.id
    if (!algorithmId) {
      return
    } 
  
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }

    const requestData = genWeightListRequest()
    const response = await wsManager.sendMessage(requestData, '获取智能体列表')
    if (response.status === ERR_CODE.SUCCESS) {
      updateWeightList(response)
    }
  } catch (error) {
    console.error('获取智能体列表失败:', error)
    ElMessage.error('获取智能体列表失败')
  }
}  

// 处理时间排序变化
const handleTimeSortChange = async () => {
  getAlgoWeightlist()
}

// 获取算法列表
const getAlgorithmList = async () => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
     
    const requestData = {
      operation: 'get_algorithmlist',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    
    const response = await wsManager.sendMessage(requestData, '接收算法列表')
    if (response.status === ERR_CODE.SUCCESS) {
      algorithmList.value = response.params.algorithmList
      ElMessage.success('接收算法列表成功')
    }
  } catch (error) {
    ElMessage.error('获取算法列表失败')
    console.error('获取算法列表失败:', error)
  }
}

// 添加处理函数
const handleWeightTypeChange = async (selectedValues) => {
  try {
    const requestData = genWeightListRequest()
    if (!requestData) {
      nextTick(() => {
        weightType.value = null
      })
      return
    }

    if (selectedValues[0] === 'preset') {
      requestData.params.type = selectedValues[0]
      const response = await wsManager.sendMessage(requestData, '预设权重')
      if (response.status !== ERR_CODE.SUCCESS || response.isNull) {
        ElMessage.error('设置权重类别失败')
        return
      }

      weightType.value = selectedValues[0]
      updateWeightList(response)
    
    } else if (selectedValues[0] === 'user') {
      requestData.params.type = selectedValues[1]
      if (selectedValues[1] !== 'completed' && selectedValues[1] !== 'incompleted') {
        ElMessage.error('未找到对应的算法ID');
        return;
      }

      weightType.value = selectedValues[0]
      const response = await wsManager.sendMessage(requestData, '预设权重')
      if (response.status !== ERR_CODE.SUCCESS || response.isNull) {
        ElMessage.error('设置权重类别失败')
        return
      }
      weightType.value = selectedValues[1] 
      updateWeightList(response)

    } else {
      ElMessage.error('非法选项');
      return;
    }
  } catch (error) {
    console.error('处理权重类型选择时出错:', error);
  }
};

// 处理算法选择
const handleAlgorithmChange = async () => {
  if (!selectedAlgorithm.value) {
    return
  }
  
  const algorithm = algorithmList.value.find(item => item.name === selectedAlgorithm.value)
  const algorithmId = algorithm?.id
  algorithmID.value = algorithmId
  if (!algorithmId) {
    return
  }
  
  algorithmScene.value = algorithm.describe || ''
  showSchemeSelection.value = true
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    
    // 获取用户列表
    const userRequestData = {
      operation: 'get_weight_user_list',
      params: {
        algorithmID: algorithmId
      },
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    const userResponse = await wsManager.sendMessage(userRequestData)
    if (userResponse.status === ERR_CODE.SUCCESS) {
      weightCreator.value = ''
      // 使用响应式数据更新用户列表
      userList.value = userResponse.params.userList
    }

    weightList.value = []
    weightType.value = null
  } catch (error) {
    console.error('获取数据失败:', error)
    ElMessage.error('获取数据失败')
  }
}

// 处理权重创建用户选择变化
const handleWeightCreatorChange = async () => {
  getAlgoWeightlist()
}

const handleWeightVisibilityChange = async (weight) => {
  try {
    const requestData = {
      operation: 'switch_weight_visible',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        weightID: weight.id
      },
    }
    
    const response = await wsManager.sendMessage(requestData, '智能体可见性切换');
    if (response.status === ERR_CODE.SUCCESS) {
      ElMessage.success('智能体可见性切换成功');
    } else {
      ElMessage.error('智能体可见性切换失败');
      weight.isPrivate = !weight.isPrivate;
    }
  } catch (error) {
    ElMessage.error('请求失败：' + error.message);
    weight.isPrivate = !weight.isPrivate; // 恢复原状态
  }
}

// 按钮状态
const buttonStates = ref({
  home: '正常',
  user: '正常',
  dataImport: '正常',
  dataManage: 'normal',
  dataAnnotation: 'normal'
})

// 获取当前时间
const currentTime = ref('')

// WebSocket连接状态
const wsConnected = ref(false)

// 初始化WebSocket连接
const initWebSocket = async () => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    wsConnected.value = true
  } catch (error) {
    console.error('WebSocket连接失败:', error)
  }
}

const getAbilityAccessState = async () => {
  const requestData = {
    operation: 'get_val_state',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
  }
  
  const response = await wsManager.sendMessage(requestData, '获取能力评估状态')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('获取能力评估状态') 
    return
  }
  
  if (response.params.state === 0) {
    getAlgorithmList() // 获取算法列表
  } 
  else if (response.params.state === 1 || response.params.state === 2) {
    let tipContent = '能力评估正在进行中，点击确定跳转到能力评估运行页面'
    if (response.params.state === 2) {
      tipContent = '能力评估已完成，点击确定跳转到评估结果展示页面'
      localStorage.setItem('isAbilityAccessStateDone', true);
    } 
    
    let boxAttr = { confirmButtonText: '确定', showClose: false}
    ElMessageBox.alert(tipContent, '', boxAttr).then(() => {
      router.push('/start-access')
    })
  } else if (response.params.state === 3) {
    let tipContent = '能力评估过程出现错误，确定返回创建页面' 
    let boxAttr = { confirmButtonText: '确定', showClose: false}
    ElMessageBox.alert(tipContent, '', boxAttr).then(() => {
      router.push('/ability-access')
    })
  } else {
    ElMessage.error('系统繁忙')
    router.push('/')
  }
}

onMounted(() => {
  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000) 
  
  initWebSocket()
  getAbilityAccessState()

  getAlgorithmList()
})

// 返回主页
const goToHome = () => {
  router.push('/')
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

// 处理开始评估
const handleStartEvaluate = async () => {
  if (!selectedAlgorithm.value || !selectedWeight.value) {
    ElMessage.warning('请先选择算法和智能体')
    return
  }
  
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    
    const requestData = {
      operation: 'start_val',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        algorithmID: algorithmID.value,
        weightID: weightID.value,
        weightType: weightType.value,
      },
    }
    
    const response = await wsManager.sendMessage(requestData, '开始评估')
    if (response.status === ERR_CODE.SUCCESS) {
      router.push('/start-access')
    } else {
      ElMessage.error('开始评估失败')
    }
  } catch (error) {
    console.error('开始评估请求失败:', error)
    ElMessage.error('开始评估请求失败')
  }
}

const filteredWeightList = computed(() => {
  let filtered = weightList.value
  
  // 根据创建用户筛选
  if (weightCreator.value) {
    filtered = filtered.filter(weight => weight.creator === weightCreator.value)
  }
  
  // 根据时间排序
  if (timeSort.value === '时间倒序') {
    filtered.sort((a, b) => new Date(b.date) - new Date(a.date))
  } else {
    filtered.sort((a, b) => new Date(a.date) - new Date(b.date))
  }
  
  return filtered
})
</script>

<template>
  <div class="data-management">
    <!-- 左侧边栏 -->
    <div class="sidebar">
      <!-- <div class="logo">
        <img src="/pic/dataManagement/logo-菜单左上方位置.png" alt="Logo">
      </div>
      <div class="nav-buttons">
        <div class="nav-button"
             @mouseenter="handleMouseEnter('dataManage')"
             @mouseleave="handleMouseLeave('dataManage')"
             @mousedown="handleMouseDown('dataManage')"
             @mouseup="handleMouseUp('dataManage'); goToDataManagement()">
          <img :src="`/pic/dataManagement/数据管理-${buttonStates.dataManage === 'normal' ? '正常' : '悬浮'}.png`" alt="数据管理">
        </div>

        <div class="nav-button"
             @mouseenter="handleMouseEnter('dataAnnotation')"
             @mouseleave="handleMouseLeave('dataAnnotation')"
             @mousedown="handleMouseDown('dataAnnotation')"
             @mouseup="handleMouseUp('dataAnnotation'); goToDataAnnotation()">
          <img :src="`/pic/dataManagement/数据标注-${buttonStates.dataAnnotation === 'normal' ? '正常' : '悬浮'}.png`" alt="数据标注">
        </div>
      </div> -->
    </div>

    <!-- 主要内容区域 -->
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
      <div class="content-area">
        <!-- 在此处添加 -->
        <!-- 能力评估 -->
        <div class="ability-ccess">
          <div class="title-area">
            <div class="title">
              <img src="/pic/trainingManagement/模型训练-正常.png" alt="模型训练">
              <span>能力评估创建</span>
            </div>
          </div>
          <!-- 虚线分隔线 -->
          <div class="divider-line">
            <img src="/pic/trainingManagement/虚线横向.png" alt="分隔线">
          </div>
          <!-- 算法设置步骤 -->
          <div class="algorithm-setup" v-if="currentStep === 1">
            <!-- 算法选择区域 -->
            <div class="algorithm-selection-area">
              <!-- 智能体模板 -->
              <div class="algorithm-name">
                <span>智能体模板：</span>
                <select v-model="selectedAlgorithm" @change="handleAlgorithmChange">
                  <option value="" disabled>选择算法</option>
                  <option v-for="algo in algorithmList" :key="algo.id" :value="algo.name">{{ algo.name }}</option>
                </select>
              </div>

              <!-- 智能体说明 -->
              <div class="algorithm-scene">
                <span>智能体说明：</span>
                <input type="text" v-model="algorithmScene" placeholder="请输入智能体说明" readonly>
              </div>
            </div>
            
            <!-- 智能体选择 -->
            <div class="weight-selection">
              <!-- 智能体筛选区域 -->
              <div class="weight-filter-area">
                <div class="weight-type filter-row">
                  <span>权重类型：</span>
                  <el-cascader 
                    v-model="weightType"
                    :options="weightOptions"
                    @change="handleWeightTypeChange"
                    clearable
                  ></el-cascader>
                </div>
                
                <!-- 权重创建用户 -->
                <div v-if="weightType === 'preset' || weightType === 'user'" class="weight-creator filter-row">
                  <span>权重创建用户：</span>
                  <select v-model="weightCreator" @change="handleWeightCreatorChange">
                    <option value="">全部用户</option>
                    <option v-for="user in userList" :value="user.name" :key="user.uid">{{ user.name }}</option>
                  </select>
                </div>
                
                <!-- 时间排序 -->
                <div v-if="weightType === 'preset' || weightType === 'user'" class="time-sort filter-row">
                  <span>时间排序方式：</span>
                  <select v-model="timeSort" @change="handleTimeSortChange">
                    <option value="latest">时间正序</option>
                    <option value="oldest">时间倒序</option>
                  </select>
                </div>
              </div>
              
              <!-- 智能体列表 -->
              <div class="weight-list">
                <div class="weight-item" v-for="weight in weightList" :key="weight.id">
                  <el-row class="weight-title">
                    <div class="weight-header">
                      <input type="radio" v-model="selectedWeight" :id="`weight-${weight.id}`" name="weight" :value="weight.id" @change="weightID = weight.id">
                      <label :for="`weight-${weight.id}`">智能体{{ weight.name.slice(-1) }}</label>
                    </div>
                    <el-switch v-model="weight.isPrivate" inline-prompt active-text="私有" inactive-text="公共" @change="handleWeightVisibilityChange(weight)" />
                  </el-row>
                    <div class="weight-info" style="text-align: left;">
                    <div>权重创建用户：{{ weight.creator }}</div>
                    <div>权重创建日期：{{ weight.date }}</div>
                    <div>得分：{{ weight.score }}</div>
                  </div>
                </div>
              </div>  
              <!-- 开始评估按钮 -->
              <div class="start-evaluate-button"
                  @mouseenter="handleMouseEnter('startEvaluate')"
                  @mouseleave="handleMouseLeave('startEvaluate')"
                  @mousedown="handleMouseDown('startEvaluate')"
                  @mouseup="handleMouseUp('startEvaluate'); handleStartEvaluate()"
                  >
                开始评估
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

</template>

<style scoped>
.data-management {
  display: flex;
  height: 100vh;
  background-color: #f0f2f5;
}

.sidebar {
  width: 0px;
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

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.top-bar {
  height: 60px;
  background-color: white;
  display: flex;
  align-items: center;
  padding: 0 20px;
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

.dataset-management {
  padding: 20px;
  flex: 1;
  overflow-y: auto;
}

.data-import-button {
  margin-bottom: 20px;
  cursor: pointer;
}

.status-legend {
  display: flex;
  margin-bottom: 20px;
  gap: 20px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 5px;
}

.legend-item img {
  width: 20px;
  height: 20px;
}

.dataset-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 20px;
}

.dataset-card {
  background-color: white;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.dataset-image {
  position: relative;
  width: 100%;
  padding-top: 100%;
}

.dataset-image img {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.status-icon {
  position: absolute;
  bottom: 10px;
  left: 10px;
  width: 24px !important;
  height: 24px !important;
}

.dataset-info {
  padding: 10px;
}

.dataset-name {
  font-size: 14px;
  color: #333;
  margin-bottom: 10px;
}

.progress-bar {
  height: 4px;
  background-color: #e0e0e0;
  border-radius: 2px;
  overflow: hidden;
  margin-bottom: 5px;
}

.progress {
  height: 100%;
  background-color: #4a6baf;
  transition: width 0.3s ease;
}

.progress-text {
  font-size: 12px;
  color: #666;
  text-align: right;
}

/* 右键菜单样式 */
.context-menu {
  position: fixed;
  background-color: white;
  border-radius: 4px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  z-index: 1000;
  min-width: 120px;
}

.context-menu-item {
  padding: 8px 12px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.context-menu-item:hover {
  background-color: #f0f2f5;
}

.context-menu-item.disabled {
  color: #ccc;
  cursor: not-allowed;
}

.context-menu-item.disabled:hover {
  background-color: transparent;
}

/* 筛选弹窗样式 */
.filter-dialog {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: white;
  border-radius: 8px;
  box-shadow: 0 2px 20px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  width: 800px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  max-height: 90vh;
}

.filter-dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background-color: #4a6baf;
  color: white;
  border-top-left-radius: 8px;
  border-top-right-radius: 8px;
}

.close-button {
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  cursor: pointer;
}

.auto-filter-section {
  padding: 16px;
  display: flex;
  align-items: center;
  gap: 16px;
}

.auto-filter-button {
  background-color: #4a6baf;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 4px;
  cursor: pointer;
}

.auto-filter-button:disabled {
  background-color: #cccccc;
  cursor: not-allowed;
}

.progress-bar-container {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
}

.progress-bar {
  flex: 1;
  height: 8px;
  background-color: #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}

.progress {
  height: 100%;
  background-color: #4a6baf;
  transition: width 0.3s ease;
}

.transfer-container {
  display: flex;
  padding: 0 16px 16px;
  gap: 16px;
  flex: 1;
  min-height: 300px;
  overflow: hidden;
}

.transfer-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}

.panel-header {
  padding: 8px 12px;
  background-color: #f5f5f5;
  border-bottom: 1px solid #e0e0e0;
  font-weight: bold;
}

.file-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 8px;
}

.file-item {
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.2s;
}

.file-item.selected {
  border-color: #4a6baf;
  background-color: rgba(74, 107, 175, 0.1);
}

.file-item img {
  width: 100%;
  height: 80px;
  object-fit: cover;
}

.file-name {
  padding: 4px;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
}

.transfer-buttons {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
}

.transfer-buttons button {
  background-color: #4a6baf;
  color: white;
  border: none;
  width: 30px;
  height: 30px;
  border-radius: 4px;
  cursor: pointer;
}

.filter-dialog-footer {
  display: flex;
  justify-content: flex-end;
  padding: 16px;
  gap: 12px;
  border-top: 1px solid #e0e0e0;
}

.cancel-button, .confirm-button {
  padding: 8px 16px;
  border-radius: 4px;
  cursor: pointer;
}

.cancel-button {
  background-color: white;
  border: 1px solid #d9d9d9;
  color: #333;
}

.confirm-button {
  background-color: #4a6baf;
  border: none;
  color: white;
}

/* 数据集详情弹窗样式 */
.detail-dialog {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: white;
  border-radius: 8px;
  box-shadow: 0 2px 20px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  width: 800px;
  max-width: 90vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
}

.detail-dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background-color: #4a6baf;
  color: white;
  border-top-left-radius: 8px;
  border-top-right-radius: 8px;
}

.detail-content {
  padding: 16px;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
  max-height: 70vh;
}

.detail-file-item {
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}

.detail-file-item img {
  width: 100%;
  height: 120px;
  object-fit: cover;
}
.param-scheme-list,
.weight-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 15px;
  margin-bottom: 20px;
}

.param-scheme-item,
.weight-item {
  border: 1px solid #ddd;
  border-radius: 4px;
  padding: 10px;
}

.param-scheme-header,
.weight-header {
  font-weight: bold;
  margin-bottom: 5px;
}

.param-scheme-desc {
  margin-bottom: 10px;
  font-size: 14px;
  color: #666;
}

.weight-filter-area {
  margin-bottom: 15px;
  margin-right: 10%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.weight-filter-area span {
  min-width: 100px;
  display: inline-block;
}

.weight-filter-area .el-select {
  width: 200px;
}

.weight-creator,
.time-sort {
  flex: 1;
  margin-right: 20px;
}

.weight-creator select,
.time-sort select {
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.weight-info {
  font-size: 14px;
  color: #666;
}

.weight-type {
  display: flex;
  align-items: center;
}

/* 内容区域样式 */
.content-area {
  flex: 1;
  padding: 20px;
  overflow-y: auto;
  position: relative;
  height: 100%;
}

.step-divider{
  margin-left: -50%;
}

.divider-line img{
  width: 100%;
  margin-bottom: 20px;

}

.title-area {
  display: flex;
  /* justify-content: space-between; */
  align-items: center;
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
.ability-ccess {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  height: auto;
}

.weight-selection {
  margin-bottom: 20px;
}

/* 算法设置步骤样式 */
.algorithm-setup {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  margin-bottom: 20px;
  flex: 4;
  margin-right: 5%;
  margin-left: 10%;
  width: 80%;
}

.algorithm-selection-area {
  display: flex;
  align-items: center;
  gap: 20%;
  margin-bottom: 20px;
}

.algorithm-name,
.algorithm-scene {
  flex: 1;
  display: flex;  
  align-items: center;
  gap: 8px;
}

.algorithm-name select,
.algorithm-scene input {
  flex: 1;
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.start-evaluate-button {
  width: 100px;
  margin-left: 85%;
  background-color: #4a6baf;
  color: white;
  border: none;
  border-radius: 4px;
  padding: 10px 20px;
  cursor: pointer;
  font-size: 16px;
  transition: background-color 0.3s;
}

.start-evaluate-button:hover {
  background-color: #3a5a9f;
}


.weight-title{
  margin-left: 35%;
}

.el-switch {
  margin-left: 40%;
  height: 25px;
}

.filter-row {
  display: flex;
  align-items: center;
}

.filter-row > span {
  min-width: 120px;
  text-align: left;
}
</style>