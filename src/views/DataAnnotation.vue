<script setup>
import { ref, reactive, onMounted } from 'vue'

import { useRouter } from 'vue-router'
import { ElMessageBox, ElMessage, ElDialog, ElInput, ElTable, ElTableColumn } from 'element-plus'
import { Upload } from '@element-plus/icons-vue'
import { wsManager } from '../utils/websocket'
import * as ElIcons from '@element-plus/icons-vue'
import * as MouseEvent from '../utils/mouseEvent.js'
import { ERR_CODE } from '../utils/constants.js'
import * as Constant from '../utils/constants.js'
import * as Common from '../utils/common.js'

// 获取当前时间
const currentTime = ref('')

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称
const isEditing = ref(false) // Track editing state

let uploadedSize = 0;

// 按钮状态
const buttonStates = ref({
  home: '正常',
  user: '正常',
  dataImport: '正常',
  dataManage: 'normal',
  dataAnnotation: 'normal'
})

// 每行操作按钮状态
const rowButtonStates = ref({})
const rowButtonStatesNew = ref({})

// 页面禁用状态、页面提示框禁用状态
const isPageDisabled = ref(false);
const isLabelTipDialogDisabled = ref(false);

// 删除子进程弹窗
const isProcessDeleteDialogVisible = ref(false)
const deleteProcessId = ref('')

// 鼠标事件处理
const handleMouseEnter = (button, rowId) => {
  if (rowId) {
    if (!rowButtonStates.value[rowId]) {
      rowButtonStates.value[rowId] = {}
    }
    rowButtonStates.value[rowId][button] = '悬浮'
  } else {
    buttonStates.value[button] = '悬浮'
  }
  // alert(rowButtonStates.value[rowId][button])
}

const handleMouseLeave = (button, rowId) => {
  if (rowId) {
    if (!rowButtonStates.value[rowId]) {
      rowButtonStates.value[rowId] = {}
    }
    rowButtonStates.value[rowId][button] = '正常'
  } else {
    buttonStates.value[button] = '正常'
  }
  // alert(rowButtonStates.value[rowId][button])
}

const handleMouseDown = (button, rowId) => {
  if (rowId) {
    if (!rowButtonStates.value[rowId]) {
      rowButtonStates.value[rowId] = {}
    }
    rowButtonStates.value[rowId][button] = '点击'
  } else {
    buttonStates.value[button] = '点击'
  }
  // alert(rowButtonStates.value[rowId][button])
}

const handleMouseUp = (button, rowId) => {
  if (rowId) {
    if (!rowButtonStates.value[rowId]) {
      rowButtonStates.value[rowId] = {}
    }
    rowButtonStates.value[rowId][button] = '悬浮'
  } else {
    buttonStates.value[button] = '悬浮'
  }
  // alert(rowButtonStates.value[rowId][button])
}

const calculateHash = async (file) => {
  if (!file || !file.arrayBuffer) {
    throw new Error('无效的文件对象或文件对象不支持arrayBuffer方法');
  }
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0')).join('');
}

const uploadFile = async (file, sessionId, port, gateway) => {
  console.log("file", file)
  console.log("file.arrayBuffer()", file.arrayBuffer())
  const CHUNK_SIZE = 1024 * 1024; // 1MB
  
  // 使用动态地址建立新的WebSocket连接
  const serverIp = await fetch('/config.xml').then(res => res.text()).then(str => (new DOMParser()).parseFromString(str, 'text/xml').querySelector('ip').textContent);
  const dataWs = new WebSocket(`ws://${serverIp}:${port}${gateway}`);
  await new Promise((resolve, reject) => {
    dataWs.onopen = resolve;
    dataWs.onerror = reject;
  });
  
  let fileUploaded = 0;
  
  try {
    // 确保file是有效的File对象
    if (!file.arrayBuffer) {
      throw new Error('无效的文件对象111');
    }
    // 统一处理两种文件对象结构
    const fileObj = file.file || file;
    // 验证文件对象是否支持arrayBuffer方法
    if (!fileObj.arrayBuffer) {
      throw new Error('文件对象不支持arrayBuffer方法');
    }
    
    // console.log(fileObj)

    const requestData = {
      session_id: sessionId,
      name: fileObj.name,
      size: fileObj.size,
      hash: await calculateHash(fileObj)
    }
    console.log(requestData)
    // 发送文件元数据
    dataWs.send(JSON.stringify(requestData));

    // 分块上传
    let offset = 0;
    while (offset < file.size) {
      const chunk = file.slice(offset, offset + CHUNK_SIZE);
      dataWs.send(await chunk.arrayBuffer());
      fileUploaded += chunk.size;
      uploadedSize += chunk.size;
      
      // 下面添加对元素是否存在的检查，避免出现空指针错误。
      // const progress = (uploadedSize / totalSize * 100).toFixed(1);
      // const progressBar = document.querySelector('.upload-progress-bar');
      // if (progressBar) {
      //   progressBar.style.width = `${progress}%`;
      // } else {
      //   console.error('进度条元素未找到'); 
      // }
      
      offset += chunk.size;
    }
  } catch (error) {
    console.error('文件上传出错:', error);
    throw error;
  } finally {   
    // 确保关闭WebSocket连接
    if (dataWs && dataWs.readyState === WebSocket.OPEN) {
      dataWs.close();
    }
  }
}

// 打开文件选择对话框
const fileInput = ref(null)

// 处理文件选择
const selectImportFile = async () => {
  try {
    const fileInput = document.createElement('input')
    fileInput.type = 'file'
    fileInput.multiple = false
    fileInput.accept = '.nmsi'
    fileInput.style.display = 'none'
    document.body.appendChild(fileInput)
    
    // 触发文件选择对话框
    fileInput.click()
    
    // 处理文件选择
    fileInput.onchange = async () => {
      const files = Array.from(fileInput.files);
      if (files.length === 0) {
        ElMessage.warning('请选择文件')
        return
      }
      
      // 确保文件存在，读取文件名称，目前只允许导入单个文件，这里取数组第一个元素
      const file = files[0]; // 
      const requestData = {
        operation: 'import_process',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          name: file.name,
          size: file.size,
        }
      };
      
      let response = await wsManager.sendMessage(requestData, '文件导入')
      if (response.status !== 1) {
        ElMessage.error('请求后端回复异常')
        return
      } 
      
      ElMessage.success('开始上传文件...');
      const { port, gateway, session_id} = response.params;
      await uploadFile(file, session_id, port, gateway);
      
      // 上传完成后，等待后端确认完成
      const comfirmRequestData = {
        operation: 'import_process_done',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          session_id: session_id,
        }
      }
      response = await wsManager.sendMessage(comfirmRequestData, '导入文件确认')
      if (response.status !== 1) {
        ElMessage.error('请求后端回复异常')
        return
      }
      
      // 更新本地标注任务列表数据
      updateAnnotationTaskData(response)
    }
  } catch (error) {
    console.error('导入文件出错:', error)
    ElMessage.error('导入文件失败')
  }
}

// 路由
const router = useRouter()

// 返回主页
const goToHome = () => {
  // alert(1)
  router.push('/')
}

const goToDataManagement = () => {
  router.push('data-management')
} 

const goToDataAnnotation = () => {
  router.push('/data-annotation')
}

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

// 标注任务列表
const statusTypeMap = {
  unlabeled: 'warning',
  labeling: 'normal',
  labeled: 'success'
}
const statusLabels = {
  unlabeled: '未标注',
  labeling: '标注中',
  labeled: '已完成'
}

// 更新本地标注任务列表数据
const updateAnnotationTaskData = (response, clear) => { 
  if (clear) {
    annotationTasks.value = []; // 清空任务列表
  } 
  
  const newTasks = response.params.filter(task => !annotationTasks.value.some(t => t.id === task.id)).map(task => ({
    id: task.id,
    source: '标注来源',
    name: task.name,
    description: task.desc,
    status: task.labelstatus
  }));
  
  annotationTasks.value = annotationTasks.value.concat(newTasks);
 
  // 在获取任务列表后初始化 
  annotationTasks.value.forEach(task => { 
    if (!rowButtonStates.value[task.id]) { 
      rowButtonStates.value[task.id] = { 
        annotate: '正常', 
        delete: '正常', 
        share: '正常' 
      } 
    } 
    if (!rowButtonStatesNew.value[task.id]) { 
      rowButtonStatesNew.value[task.id] = { 
        annotate: {type: '正常', color: 'initial'}, 
        delete: {type: '正常', color: 'initial'}, 
        pack: {type: '正常', color: 'initial'}, 
        share: {type: '正常', color: 'initial'}, 
      } 
    } 
  }) 
}

// 获取标注任务列表
const getAnnotationTasks = async () => {
  try {
    let response = {
      operation: 'get_processlist',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: []
    }
    
    const requestData = {
      operation: 'get_processlist',
      authToken: localStorage.getItem('authToken') || '',
      params: []
    } 
    response = await wsManager.sendMessage(requestData, '获取标注任务列表');
    if (response.status !== 1) {
      ElMessage.error('请求后端回复异常')
      return
    }
  
    // 更新本地标注任务列表数据
    updateAnnotationTaskData(response)
  } catch (error) {
    console.error('获取标注任务列表失败:', error)
    ElMessage.error('获取标注任务列表失败')
  }
}

// 组件挂载时获取任务列表
onMounted(() => {
  systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000)

  getAnnotationTasks()
  initWebSocket()
  
  // Initialize button states for all tasks
  annotationTasks.value.forEach(task => {
    if (!rowButtonStates.value[task.id]) {
      rowButtonStates.value[task.id] = {
        annotate: '正常',
        delete: '正常',
        share: '正常'
      }
    }
    if (!rowButtonStatesNew.value[task.id]) { 
      rowButtonStatesNew.value[task.id] = { 
        annotate: {type: '正常', color: 'initial'}, 
        delete: {type: '正常', color: 'initial'}, 
        pack: {type: '正常', color: 'initial'}, 
        share: {type: '正常', color: 'initial'}, 
      } 
    } 
  })
})

// 模拟数据 
const annotationTasks = ref([
  // { id: 1, source: '标注来源1', name: '进程1', description: '描述描述描述描述描述描述描述描述描述描述描述描述', status: 2 },
  // { id: 2, source: '标注来源2', name: '进程2', description: '描述描述描述描述描述描述描述描述描述描述描述', status: 1 },
  // { id: 3, source: '标注来源3', name: '进程3', description: '描述描述描述描述描述描述描述描述描述描述描述', status: 1 },
  // { id: 4, source: '标注来源4', name: '进程4', description: '描述描述描述描述描述描述描述描述描述描述描述', status: 0 },
  // { id: 5, source: '标注来源5', name: '进程5', description: '描述描述描述描述描述描述描述描述描述描述描述', status: 0 }
])

const showCreateDialog = ref(false)
const showPackageDialog = ref(false)
const showDatasetDialog = ref(false)
const selectedDatasets = ref([])
const availableDatasets = ref([])
const taskForm = ref({
  name: '',
  description: '',
  images: []
})


const handleBack = () => {
  showCreateDialog.value = false
}

const handleRefresh = () => {
  // 刷新图片预览
  console.log('刷新图片预览')
}

const handleDownload = async () => {
  // 下载图片
  console.log('下载')
}

// const handleCreate = async () => {
//   showCreateDialog.value = true
//   try {
//     const response = await wsManager.sendMessage({
//       operation: 'get_labeldata',
//       params: [],
//       authToken: 'string'
//     })
//     if (response.status === ERR_CODE.SUCCESS) {
//       availableDatasets.value = response.params
//     }
//   } catch (error) {
//     console.error('获取数据集失败:', error)
//     ElMessage.error('获取数据集失败')
//   }
// }

const handleMultiSelect = () => {
  console.log('多选功能')
}

const handleUpload = async () => {
  showDatasetDialog.value = false
  try {
    const response = await wsManager.sendMessage({
      operation: 'newlabel_confirm',
      params: {
        name: taskForm.value.name,
        desc: taskForm.value.description,
        datalist: selectedDatasets.value
      },
      authToken: 'string'
    })
    if (response.status === ERR_CODE.SUCCESS) {
      annotationTasks.value = response.params
      ElMessage.success('创建任务成功')
    }
  } catch (error) {
    console.error('创建任务失败:', error)
    ElMessage.error('创建任务失败')
  }
}

const showAnnotationList = () => {
  listDialogVisible.value = true
}

const listDialogVisible = ref(false)
const taskList = ref([
  {
    id: 1,
    name: '标注任务1',
    description: '这是第一个标注任务的描述',
    status: '未执行'
  },
  {
    id: 2,
    name: '标注任务2',
    description: '这是第二个标注任务的描述',
    status: '执行中'
  },
  {
    id: 3,
    name: '标注任务3',
    description: '这是第三个标注任务的描述',
    status: '已完成'
  }
])

// 开始标注子进程
const handleStartLabelProcess = async (row) => {
  try {
    if (row.status === Constant.TASK_STATUS.DONE ) {
      ElMessage.error('当前标注子进程已经封包，无法开始标注')
      return
    }
    
    const requestData = {
      operation: 'start_labelprocess',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        id: row.id
      }
    } 
    let response = await wsManager.sendMessage(requestData, '开始标注子进程');
    if (response.status !== 1) {
      ElMessage.error('请求后端回复异常')
      return
    }
    
    const comfirmRequestData = {
      operation:'process_done',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        id: row.id
      }
    }
    
    isPageDisabled.value = true 
    isLabelTipDialogDisabled.value = true 
    response = await wsManager.sendMessage(comfirmRequestData, '获取标注子进程信息');
    isPageDisabled.value = false 
    isLabelTipDialogDisabled.value = false 
    if (response.status === ERR_CODE.SUCCESS) {
      // 更新本地标注任务列表数据
      updateAnnotationTaskData(response)
    }
  } catch (error) {
    console.error('获取标注子进程信息失败:', error)
    ElMessage.error('获取标注子进程信息失败')
  } finally {
    isPageDisabled.value = false
  }
}

// 删除子进程 
const handleDeleteLabelProcess = async (row) => {
  try {
    isProcessDeleteDialogVisible.value = true
    deleteProcessId.value = row.id

  } catch (error) {
    console.error('删除标注子进程失败:', error)
    ElMessage.error('删除标注子进程失败')
  }
}

// 确认删除标注子进程
const handleConfirmDeleteLabelProcess = async () => {
  isProcessDeleteDialogVisible.value = false;
  let process_id = deleteProcessId.value
  deleteProcessId.value = ''
  
  const requestData = {
    operation: 'process_delete',
    authToken: localStorage.getItem('authToken') || '',
    params: { id: process_id }
  }
  
  response = await wsManager.sendMessage(requestData, '删除标注子进程')
  if (response.status === ERR_CODE.SUCCESS) {
    ElMessage.success('删除标注子进程成功');
    updateAnnotationTaskData(response, true) 
    // console.log('删除标注子进程成功', taskList.value) 
  } else {
    console.error('确认删除标注子进程失败:', error)
    ElMessage.error('确认删除标注子进程失败')
  }
}

// 标注子进程封包
const handleCompleteLabelProcess = async (row) => {
  try {
    if (row.status === Constant.TASK_STATUS.DONE ) {
      ElMessage.error('当前任务已经完成封包，无法再次封包')
      return
    }
    
    const requestData = {
      operation: 'process_over',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        id : row.id
      }
    } 

    let response = await wsManager.sendMessage(requestData, '封包');
    if (response.status === ERR_CODE.SUCCESS) {
      // 更新本地标注任务列表数据
      updateAnnotationTaskData(response);
      ElMessageBox.alert('封包成功', '提示', {
        confirmButtonText: '确定',
        callback: () => {}
      });
    }
  } catch (error) {
    console.error('封包失败:', error)
    ElMessage.error('封包失败')
  } 
}

// 回传子进程
const handleResendLabelProcess = async (row) => {
  try {
    const requestData = {
      operation: 'process_resend',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        id : row.id
      }
    } 
    let response = await wsManager.sendMessage(requestData, '回传子进程');
    if (response.status === ERR_CODE.SUCCESS) {
      await ElMessageBox.alert(`已生成进程文件，请及时取走：${response.params.url}`, '提示', {
        confirmButtonText: '确定'
      });
    }
  } catch (error) {
    console.error('封包失败:', error)
    ElMessage.error('封包失败')
  } 
}

const handleExportTask = (row) => {
  console.log('导出任务:', row)
}

const handleDeleteTask = (row) => {
  console.log('删除任务:', row)
}

// 函数模板
const emptyFunc = async () => {
  try {
    const requestData = {
      operation: 'xxx',
      authToken: localStorage.getItem('authToken') || '',
      params: {
      }
    } 
    let response = await wsManager.sendMessage(requestData);
    if (response.status !== 1) {
      ElMessage.error('请求后端回复异常')
      return
    }
  } catch (error) {
    console.error('xxx失败:', error)
    ElMessage.error('xxx失败')
  } 
}

</script>

<template>
  <div class="data-management">
    <!--左侧边栏 -->
    <div class="sidebar">
      <div class="logo">
        <!--<img src="/pic/dataManagement/logo-菜单左上方位置.png" alt="Logo">-->
      </div>
      <div class="nav-buttons">
        <div class="nav-button"
             @mouseenter="handleMouseEnter('dataManage')"
             @mouseleave="handleMouseLeave('dataManage')"
             @mousedown="handleMouseDown('dataManage')"
             @mouseup="handleMouseUp('dataManage');goToDataManagement()">
          <img :src="`/pic/dataManagement/数据管理-${buttonStates.dataManage === 'normal' ? '正常' : '悬浮'}.png`" alt="数据管理">
        </div>
        <div class="nav-button"
             @mouseenter="handleMouseEnter('dataAnnotation')"
             @mouseleave="handleMouseLeave('dataAnnotation')"
             @mousedown="handleMouseDown('dataAnnotation')"
             @mouseup="handleMouseUp('dataAnnotation');goToDataAnnotation()">
          <img :src="`/pic/dataManagement/数据标注-${buttonStates.dataAnnotation === 'normal' ? '正常' : '悬浮'}.png`" alt="数据标注">
        </div>
      </div>
    </div>

    <!-- 主要内容区域 -->
    <div class="main-content" :disabled="isPageDisabled" :style="{ pointerEvents: isPageDisabled ? 'none' : 'auto', opacity: isPageDisabled ? 0.5 : 1 }">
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
      
      <!--  数据标注界面  -->
      <div class="annotation-content">
        <!-- 操作工具栏 -->
        <div class="action-toolbar">
          <!-- <div class="download-button""
               @mouseenter="handleMouseEnter('download')"
               @mouseleave="handleMouseLeave('download')"
               @mousedown="handleMouseDown('download')"
               @mouseup="handleMouseUp('download')">
            <img :src="`/pic/dataManagement/-${buttonStates.user}.png`" alt="用户">
          </div> -->
          
        <!-- <button class="success-button" @click="handleDownload">导出数据集</button> -->
        
        <div>
          <button @click="selectImportFile">导入</button>
          <input type="file" ref="fileInput" style="display: none; border: none !important; outline: none !important; box-shadow: none !important;" @change="selectImportFile">
        </div>

        </div>
        <!-- 任务表格区 -->
        <el-table :data="annotationTasks" style="width: 100%" height="calc(100vh - 180px)" border>
          <el-table-column label="序号" width="60" align="center">
            <template #default="{ $index }"> {{ $index + 1 }}</template>
          </el-table-column>
          <el-table-column prop="id" label="标注进程来源" width="180" align="left" header-align="center" />
          <el-table-column prop="name" label="标注进程名称" width="180" align="left" header-align="center" />
          <el-table-column prop="description" label="描述" min-width="300" align="left" header-align="center" />
          <el-table-column prop="status" label="状态" width="150" align="center">
            <template #default="{ row }">
              <div>
                <el-button :type="Constant.TASK_STATUS_IMAGE_MAP[row.status].button_type" round>{{ Constant.TASK_STATUS_IMAGE_MAP[row.status].text }}</el-button>
                <!-- <img :src="Constant.TASK_STATUS_IMAGE_MAP[row.status].img" style="width: 24px; height: 24px" /> -->
              </div>
            </template>
          </el-table-column>

          <el-table-column class="operation_column" label="操作" width="320" align="left" header-align="center" >
            <template #default="{ row }">
              <div style="display: flex; gap: 40px; margin-top: 8px; margin-left: 15px; ">
                <div class="operation-normal-button"
                  @click="handleStartLabelProcess(row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStatesNew, 'annotate', row.id)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStatesNew, 'annotate', row.id)">
                  <!-- <img :src="`/pic/dataAnnotation/标注-${rowButtonStates[row.id]['annotate'] === '正常' ? '正常' : rowButtonStates[row.id]['annotate'] === '悬浮' ? '悬浮' : '点击'}.png`" alt="标注" /> -->
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStatesNew[row.id]['annotate'].color }"><ElIcons.Edit /></el-icon>
                </div>
                <div class="operation-delete-button"
                  @click="handleDeleteLabelProcess(row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStatesNew, 'delete', row.id)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStatesNew, 'delete', row.id)">
                  <!-- <img :src="`/pic/dataAnnotation/小删除-${rowButtonStates[row.id]['delete'] === '正常' ? '正常' : rowButtonStates[row.id]['delete'] === '悬浮' ? '悬浮' : '点击'}.png`" alt="删除" /> -->
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStatesNew[row.id]['delete'].color }"><ElIcons.Delete /></el-icon>
                </div>
                <div class="operation-normal-button"
                  @click="handleCompleteLabelProcess(row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStatesNew, 'pack', row.id)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStatesNew, 'pack', row.id)">
                  <!-- <img :src="`/pic/dataAnnotation/标注-${rowButtonStates[row.id]['annotate'] === '正常' ? '正常' : rowButtonStates[row.id]['annotate'] === '悬浮' ? '悬浮' : '点击'}.png`" alt="标注" /> -->
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStatesNew[row.id]['pack'].color }"><ElIcons.Box /></el-icon>
                </div>
                <div class="operation-share-button"
                  @click="handleResendLabelProcess(row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStatesNew, 'share', row.id)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStatesNew, 'share', row.id)">
                  <!-- <img :src="`/pic/dataAnnotation/分享-${rowButtonStates[row.id]['share'] === '正常' ? '正常' : rowButtonStates[row.id]['share'] === '悬浮' ? '悬浮' : '点击'}.png`" alt="分享" /> -->
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStatesNew[row.id]['share'].color }"><ElIcons.Share /></el-icon>
                </div>
              </div>
            </template>
          </el-table-column>
        </el-table>

        <!-- 新建标注任务弹窗 -->
        <el-dialog
          v-model="showCreateDialog"
          :title="isEditing ? '编辑标注任务' : '新建标注任务'"
          width="800px"
          custom-class="create-dialog"
        >
          <div class="dialog-content">
            <!-- 顶部名称输入 -->
            <div class="dialog-header">
              <el-input
                v-model="taskForm.name"
                :placeholder="isEditing ? '编辑任务名称' : '请输入标注任务名称'"
                clearable
                style="width: 300px"
              />
            </div>

            <!-- 中央内容区 -->
            <div class="dialog-body">
              <el-row :gutter="20">
                <!-- 左侧图片面板 -->
                <el-col :span="16">
                  <div class="image-panel">
                    <div
                      v-if="taskForm.images.length === 0"
                      @click="handleUpload"
                      class="upload-placeholder"
                    >
                      <el-icon><Upload /></el-icon>
                      <p>添加图片，仅显示筛选完成的包，供用户选择要添加的图</p>
                    </div>
                    <div v-else class="image-grid">
                      <div v-for="(file, id) in taskForm.images" :key="id" class="image-item">
                        <img :src="file.path" :alt="file.name" class="preview-image" />
                      </div>
                    </div>
                  </div>
                </el-col>

                <!-- 右侧描述输入 -->
                <el-col :span="8" style="height: 400px">
                  <el-input
                    v-model="taskForm.description"
                    type="textarea"
                    placeholder="请输入任务描述"
                    resize="none"
                    style="height: 100%; min-height: 400px; box-sizing: border-box"
                  />
                </el-col>
              </el-row>
            </div>

            <!-- 底部操作栏 -->
            <div class="dialog-footer">
              <div class="footer-actions">
                <div class="action-buttons">
                  <el-button text @click="showCreateDialog = false">返回</el-button>
                  <el-button @click="handleRefresh">刷新</el-button>
                  <el-button type="primary" @click="handleUpload">添加</el-button>
                  <el-button @click="handleMultiSelect">多选</el-button>
                </div>
              </div>
            </div>
          </div>
        </el-dialog>

        <!-- 数据集选择弹窗 -->
        <el-dialog
          v-model="showPackageDialog"
          title="选择您的数据包"
          width="800px"
          custom-class="package-dialog"
        >
          <div class="dialog-content">
            <el-checkbox-group v-model="selectedDatasets">
              <el-table
                :data="availableDatasets"
                style="width: 100%"
                row-key="id"
                @selection-change="handleSelectionChange"
              >
                <el-table-column type="selection" width="55" :reserve-selection="true" />
                <el-table-column prop="name" label="数据集名称" />
                <el-table-column label="文件数量" width="120">
                  <template #default="{ row }">
                    <el-tag type="info">{{ row.files?.length || 0 }}</el-tag>
                  </template>
                </el-table-column>
              </el-table>
            </el-checkbox-group>

            <div class="dialog-footer">
              <el-button @click="showPackageDialog = false">取消</el-button>
              <el-button type="primary" @click="confirmPackageSelection">确定</el-button>
            </div>
          </div>
        </el-dialog>
        
        <el-dialog v-model="isLabelTipDialogDisabled" :width="'50%'" class="tip-dialog">
          <p>标注任务进行中，当前页面无法操作</p>
        </el-dialog>

        <!-- 标注任务弹窗 -->
        <el-dialog v-model="isProcessDeleteDialogVisible" :width="'30%'" class="task_delete-dialog">
          <template #title>
            <span style="text-align: left;">提示</span>
          </template>
          <p style="text-align: left;">当前删除子任务：{{ deleteProcessId }}</p>
          <p style="text-align: left;">确认删除请点击【确定】</p>
          <template #footer>
            <span class="dialog-footer">
              <el-button type="primary" @click="handleConfirmDeleteLabelProcess">确定</el-button>
            </span>
          </template>
        </el-dialog>
      </div>
    </div>
  </div>
</template>

<style scoped>

.action-toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 20px;
}

.action-toolbar button {
  padding: 6px 12px;
  font-size: 14px;
  border-radius: 4px;
  background-color: #409eff;
  color: white;
  border: none;
  cursor: pointer;
}

.action-toolbar button:hover {
  background-color: #66b1ff;
}

.action-toolbar .el-button {
  cursor: pointer;
}

.custom-table {
  width: 100%;
  margin-top: 20px;
  border-collapse: collapse;
  font-size: 14px;
}

.custom-table th {
  background-color: #f5f7fa;
  color: #606266;
  font-weight: bold;
  padding: 12px 15px;
  border-bottom: 1px solid #ebeef5;
  text-align: left;
}

.custom-table td {
  padding: 12px 15px;
  border-bottom: 1px solid #ebeef5;
  vertical-align: middle;
}

.custom-table tr:hover td {
  background-color: #f5f7fa;
}

.action-buttons {
  display: flex;
  gap: 8px;
}

.action-buttons button {
  padding: 6px 12px;
  font-size: 12px;
  border-radius: 4px;
}
.annotation-list,
.primary-button {
  background-color: #409eff;
  color: white;
  margin-right: 20px;
}

.success-button {
  background-color: #67c23a;
  color: white;
}

.info-button {
  background-color: #909399;
  color: white;
}

.danger-button {
  background-color: #f56c6c;
  color: white;
}

.warning-button {
  background-color: #e6a23c;
  color: white;
}

.el-table .el-button {
  margin-right: 5px;
  cursor: pointer;
}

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

.annotation-content {
  padding: 30px;
  background-color: #ffffff;
  border-radius: 8px;
  box-shadow: 0 4px 12px 0 rgba(0, 0, 0, 0.15);
  margin: 20px;
}

.task-list-header {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 20px;
}
.dialog-header {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 20px;
}

.operation-normal-button,
.operation-delete-button,
.operation-share-button {
  width: 70px;
  display: inline-block;
}


.operation_column {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  gap: 50px !important;
}

</style>
