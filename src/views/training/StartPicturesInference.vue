<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { useRouter } from 'vue-router'
import { wsManager } from '../../utils/websocket'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as Common from '../../utils/common.js'
import { ERR_CODE } from '../../utils/constants.js'

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称
let ip = sessionStorage.getItem('ip')
let hasInferenceError = false 

// 路由
const router = useRouter()
// 返回主页
const goToHome = () => {
  router.push('/')
}

let noTaskNum = 0;

// 进度条数据
const progress = ref(0)
const loading = ref(false)

// 导出图片使用，暂时不做 
// const selectAllPics = ref(false)

// 筛选界面进度条显示状态，进度条数值 
const isFilterProcessVisible = ref(false)
const filterProcess = ref(0)
let hasFilterError = false

// 缩略图数据
const thumbnails = ref([])
const showPictureArea = ref(false)
const detectResult = ref([]) 
const selectAllTypes = ref(false)
const selectedItems = ref([])
const isIndeterminate = computed(() => {
  return selectedItems.value.length > 0 && selectedItems.value.length < detectResult.length
});

const hasNoValidItems = computed(() => {
  return detectResult.value.length === 0
});

const handleSelectAllChange = (val) => {
  selectedItems.value = val ? [...detectResult.value] : []
}

const handleSelectedItemsChange = () => {
  selectAllTypes.value = selectedItems.value.length === detectResult.value.length
}

const handleFilterInferenceResult = async () => {
  if (selectedItems.value.length === 0) {
    ElMessage.error('请至少选择一个目标类型进行筛选');
    return;
  }

  const requestData = {
    operation: 'filter_inference_result',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: {
      label_list: selectedItems.value 
    } 
  }

  const response = await wsManager.sendMessage(requestData, '推理结果目标类型筛选')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('推理结果目标类型筛选')
    return
  }

  isFilterProcessVisible.value = true
}

// 弹窗相关状态
const dialogVisible = ref(false)
const currentImageUrl = ref('')

// 显示大图
const showOriginalImage = (imageUrl) => {
  currentImageUrl.value = imageUrl
  dialogVisible.value = true
}

// 导出选中图片
const exportImages = async () => {
  // 获取选中的图片
  const selectedImages = thumbnails.value.filter(item => item.selected === true)
  console.log("selectedImages: ", selectedImages)
  if (selectedImages.length === 0) {
    ElMessage.warning('请至少选择一张图片')
    return
  }
  
  try {
    // 读取配置文件获取导出路径
    const response = await fetch('/config.xml')
    const xmlText = await response.text()
    const parser = new DOMParser()
    const xmlDoc = parser.parseFromString(xmlText, 'text/xml')
    const exportPath = xmlDoc.querySelector('export path').textContent
    
    // 保存图片到指定路径
    for (const image of selectedImages) {
      try {
        const imageResponse = await fetch(image.original, {
          mode: 'cors',
          credentials: 'include'
        })
        
        if (!imageResponse.ok) {
          throw new Error(`Failed to fetch image: ${imageResponse.status}`)
        }
        
        const blob = await imageResponse.blob()
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `${exportPath}${image.name}`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
      } catch (error) {
        console.error('导出单张图片失败:', error)
        ElMessage.warning(`图片 ${image.name} 导出失败: ${error.message}`)
      }
    }
    
    ElMessage.success(`成功导出${selectedImages.length}张图片到${exportPath}`)
  } catch (error) {
    console.error('导出图片失败:', error)
    ElMessage.error('导出图片失败，请重试')
  }
}

const getInferenceResult = async () => {
  const requestData = {
    operation: 'get_inference_result',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
  }
  
  const response = await wsManager.sendMessage(requestData, '获取推理状态')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('获取推理状态失败') 
    return
  }
  
  // 更新缩略图数据
  const result = response.params.result
  const baseUrl = `http://${ip}:${result.thumbnail.port}${result.thumbnail.gateway}`
  thumbnails.value = result.thumbnail.filelist.map(file => ({
    id: file.name,
    name: file.name,
    src: `${baseUrl}/${file.thumb}`,
    original: `${baseUrl}/${file.original_rel}`,
    selected: false
  }))
  sessionStorage.setItem('thumbnails', JSON.stringify(thumbnails.value))

  detectResult.value = Object.keys(result.detect_result);  

  // 显示缩略图区域
  showPictureArea.value = true
}

const confirmInferenceResult = async () => {
  try {
    await ElMessageBox.confirm('是否确认本次推理结果？', '', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
    })

    const requestData = {
      operation: 'confirm_inferencing',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
    }

    const response = await wsManager.sendMessage(requestData, '确认推理结果')
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('确认推理结果失败')
      return
    }

    sessionStorage.removeItem('thumbnails')
    router.push('/inference-demo')
  } catch (error) {
    console.log('用户取消重新推理')
  }
}

// 推理心跳
const handleInferenceHeartbeat = async (data) => {
  if (data.params.status === 'error') {
    if (!hasInferenceError) {
      hasInferenceError = true 
      let boxAttr = { confirmButtonText: '确定', showClose: false}
      ElMessageBox.alert('推理过程出错，点击确定返回推理首页', '', boxAttr).then(async () => {
        const requestData = {
          operation: 'confirm_inferencing',
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || '',
          params: {},
        }
        
        const response = await wsManager.sendMessage(requestData, "确认推理错误")
        if (response.status !== ERR_CODE.SUCCESS) {
          ElMessage.error("确认推理错误：", response.params.status)
        }

        hasInferenceError = false 
        router.push('/inference-demo')
      })
    } 
    return
  } 

  // console.log('收到推理心跳', data)
  if (data.params.percent === -1) {
    loading.value = true
    return
  }
  
  loading.value = false
  progress.value = data.params.percent * 100
  if (data.params.status === 'unconfirmed' && noTaskNum < 3) {
    noTaskNum++;
    progress.value = 100
    const result = data.params.result
    const baseUrl = `http://${ip}:${result.thumbnail.port}${result.thumbnail.gateway}`
    
    // 更新缩略图数据
    thumbnails.value = result.thumbnail.filelist.map(file => ({
      id: file.name,
      name: file.name,
      src: `${baseUrl}/${file.thumb}`,
      original: `${baseUrl}/${file.original_rel}`,
      selected: false
    }))
    sessionStorage.setItem('thumbnails', JSON.stringify(thumbnails.value))
  
    detectResult.value = Object.keys(result.detect_result);  
    
    // 显示缩略图区域
    showPictureArea.value = true
    
    // 移除心跳监听
    if (wsManager.ws) {
      wsManager.ws.removeEventListener('message', handleInferenceHeartbeat)
    }
  } else if (data.params.status === 'inferencing') {
    noTaskNum = 0
  }
}

// 筛选
const handleFilterHeartbeat = async (data) => {
  const { params } = data 
  if (params.status === 'filtering') {
    filterProcess.value = params.percent * 100 
  } else if (params.status === 'finish') {
    isFilterProcessVisible.value = false
    const result = params.result
    const baseUrl = `http://${ip}:${result.port}${result.gateway}`
    thumbnails.value = result.filelist.map(file => ({
      id: file.name,
      name: file.name,
      src: `${baseUrl}/${file.thumb}`,
      original: `${baseUrl}/${file.original_rel}`,
      selected: false
    }))
    sessionStorage.setItem('thumbnails', JSON.stringify(thumbnails.value))
  } else if (params.status === 'error') {
    if (!hasFilterError) {
      hasFilterError = true
      let boxAttr = { confirmButtonText: '确定', showClose: false}
      ElMessageBox.alert('推理过程出错，点击确定返回推理首页', '', boxAttr).then(async () => {
        const requestData = {
          operation: 'confirm_inferencing',
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || '',
          params: {},
        }

        const response = await wsManager.sendMessage(requestData, "确认推理错误")
        if (response.status !== ERR_CODE.SUCCESS) {
          ElMessage.error("确认推理错误：", response.params.status)
        }

        hasFilterError = false 
        router.push('/inference-demo')
      })
    }
  }
}

// 添加WebSocket消息监听
const messageHandler = (event) => {
  const response = JSON.parse(event.data)
  // console.log('收到消息:', response.operation) 
  if (response.operation === 'inferenceheartbeat') {
    handleInferenceHeartbeat(response)
  } else if (response.operation === 'filterheartbeat') {
    handleFilterHeartbeat(response)
  }
}

onMounted(async () => {
  ip = sessionStorage.getItem('ip')

  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000)
  
  // 从sessionStorage恢复thumbnails数据
  if (localStorage.getItem('isInferenceStateDone') === 'true') {
    getInferenceResult()
    progress.value = 100
  }
  
  const savedThumbnails = sessionStorage.getItem('thumbnails')
  if (savedThumbnails) {
    thumbnails.value = JSON.parse(savedThumbnails)
    showPictureArea.value = thumbnails.value.length > 0
  }
  
  // 确保WebSocket连接已建立
  if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
    await wsManager.connect()
  }
 
  // 主动推送监听
  if (wsManager.ws) {
    wsManager.ws.addEventListener('message', messageHandler)
    window._currentMessageHandler = messageHandler
  }
})

onBeforeUnmount(() => {
  // 移除WebSocket消息监听
  if (wsManager.ws && window._currentMessageHandler) {
    wsManager.ws.removeEventListener('message', window._currentMessageHandler)
    delete window._currentMessageHandler
  }
})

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
        <div class="progress-container">
          <span style="margin-right: 10px;">推理进度：</span> 
          <el-progress 
            :percentage="progress" 
            :show-text="false"
            :stroke-width="8"
            style="width: 30%; text-align: left;">
          </el-progress>
          <div class="progress-text">{{ progress.toFixed(2) }}%</div>
        </div>
        
        <div class="selection-area">
          <div class="header-row">
            <el-checkbox :indeterminate="isIndeterminate" v-model="selectAllTypes" class="select-all-checkbox" :disabled="hasNoValidItems"
              @change="handleSelectAllChange">
              全选
            </el-checkbox>
            <el-button type="primary" size="small" class="filter-button" :disabled="hasNoValidItems"
              @click="handleFilterInferenceResult">
              筛选
            </el-button>
          </div>
          <el-checkbox-group v-model="selectedItems" @change="handleSelectedItemsChange" class="checkbox-group">
            <el-checkbox v-for="item in detectResult" :key="item" :value="item" class="single-checkbox">
              {{ item }}
            </el-checkbox>
          </el-checkbox-group>
        </div>
        
        <!-- 缩略图区域 -->
        <div class="thumbnail-area" v-if="showPictureArea">
          <div class="thumbnails">
            <div class="thumbnail-item" v-for="(item, index) in thumbnails" :key="index" @dblclick="showOriginalImage(item.original)">
              <label :for="'thumb' + index">
                <img :src="item.src" :alt="'缩略图' + index">
              </label>
              <!-- 用于导出功能，暂时不做  -->
              <!-- <input type="checkbox" :id="'thumb' + index" v-model="item.selected"> -->
            </div>
          </div>
          <!-- 用于导出功能，暂时不做  -->
          <!-- <div class="select-all">
            <input type="checkbox" id="selectAllPics" v-model="selectAllPics">
            <label for="selectAllPics">全选</label>
          </div> -->
        </div>
        <div class="reinference-button" style="display: flex; gap: 10px; justify-content: center;">
          <el-button type="primary" @click="confirmInferenceResult" :disabled="progress !== 100" >确认结果</el-button>
        </div>
        <!-- 大图弹窗 -->
        <div class="image-dialog" v-if="dialogVisible" @click="dialogVisible = false">
          <div class="dialog-content" @click.stop>
            <img :src="currentImageUrl" alt="大图预览">
          </div>
        </div>
      </div>
      
      <el-dialog v-model="isFilterProcessVisible" class="tip-dialog-filter" :show-close="false" :close-on-click-modal="false">
        <p>筛选中</p>
        <el-progress :percentage="filterProcess"/>
      </el-dialog>
    </div>
  </div>
</template>

<style scoped>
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

.selection-area {
  margin: 15px 0;
  margin-left: 20px;
}

.select-all-checkbox {
  display: block;
  text-align: left;
  margin-bottom: 1px;
  margin-right: 10px;
}

.checkbox-group {
  text-align: left;
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.single-checkbox {
  margin-left: 0;
  margin: 4px 0;
  white-space: nowrap;
}

.button-spacer {
  margin: 1px 0;
}

.header-row {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}

.select-all-checkbox {
  margin-right: 10px;
  margin-bottom: 0; /* 移除底部边距 */
  line-height: 32px; /* 与按钮高度匹配 */
}

.filter-button {
  margin-left: 10px;
  height: 32px;
}

.progress-container {
  display: flex;
  align-items: center;
  margin: 10px 0;
  margin-left: 20px; /* 添加左边距 */
}

.progress-text {
  margin-left: 10px;
  min-width: 60px;
}

.tip-dialog-filter {
  width: 50%;
}

.tip-dialog-filter .el-dialog__body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 150px;
}

</style>