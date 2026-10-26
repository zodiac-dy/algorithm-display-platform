<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { wsManager } from '../utils/websocket'
import * as ElIcons from '@element-plus/icons-vue'
import { ERR_CODE } from '../utils/constants.js'
import * as Constant from '../utils/constants.js'
import * as MouseEvent from '../utils/mouseEvent.js'
import * as Common from '../utils/common.js'

// 路由
const router = useRouter()

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

// DataManagement.vue 文件下页面禁用状态 
const isPageDMDisabled = ref(false)

// 数据导入弹窗显示状态
const importDialogVisible = ref(false)

// 控制导入按钮是否可用
const isImportDisabled = ref(false)

// 图片缩放、拖拽移动功能
const scale = ref(1)
const position = ref({ x: 0, y: 0 });
const isDragging = ref(false);
const startPos = ref({ x: 0, y: 0 });
const handleWheel = (e) => {
  e.preventDefault()
  if (e.deltaY < 0) {
    scale.value = Math.min(scale.value + 0.1, 10)
  } else {
    scale.value = Math.max(scale.value - 0.1, 0.5)
  }
}

const resetZoom = () => {
  scale.value = 1
  position.value = { x: 0, y: 0 }
}

const startDrag = (e) => {
  if (scale.value > 1 && e.button === 0) {
    isDragging.value = true;
    startPos.value = {
      x: e.clientX - position.value.x,
      y: e.clientY - position.value.y
    };
    // 阻止默认行为防止文本选中
    e.preventDefault();
  }
};

const dragImage = (e) => {
  // 只有在左键按下且拖动时才移动
  if (isDragging.value && e.buttons === 1) {
    position.value = {
      x: e.clientX - startPos.value.x,
      y: e.clientY - startPos.value.y
    };
  } else {
    // 如果检测到左键释放但未触发mouseup事件
    isDragging.value = false;
  }
};

const stopDrag = () => {
  isDragging.value = false;
};

const uploadFiles = ref([])
const selectedFiles = ref([])
const uploadProgress = ref(0)
let session_id = null;
let totalSize = 0;

// 标注任务弹窗状态
const taskDetailDialogVisible = ref(false)
const reviewDialogVisible = ref(false)
const currentProcess = ref(null)

// 删除任务弹窗
const isTaskDeleteDialogVisible = ref(false)
const taskDeleteInput = ref('')
const deleteTaskId = ref('')

// 审批界面进度条显示状态，进度条数值 
const isAuditProcessVisible = ref(false)
const auditProcess = ref(0)

// 审核操作配置
const AUDIT_OP = {
  'APPROVE': { action: 1, status: 'approved' },
  'REJECT': { action: 2, status: 'rejected' },
  'EMPTY': { action: 3, status: 'empty'  },
  'DISCARD': { action: 4, status: 'discarded' }   
}

// 审核数据
const reviewData = ref({
  images: [
    { name: 1, url: '/pic/dataManagement/数据集.png', status: 'pending' },
    { name: 2, url: '/pic/dataManagement/数据集.png', status: 'pending' },
    { name: 3, url: '/pic/dataManagement/数据集.png', status: 'pending' },
    { name: 4, url: '/pic/dataManagement/数据集.png', status: 'pending' },
    { name: 5, url: '/pic/dataManagement/数据集.png', status: 'pending' }
  ],
  taskId: 1,
  processId: 1,
  currentImageIndex: 0,
  imageTotal: 0, // 图片总数
})

// 右键菜单显示状态
const contextMenuCtrl = ref({
  visible : false,
  formatDisable: false,
  startFilterDisable: false
})
const contextMenuPosition = ref({ x: 0, y: 0 })
const currentDataset = ref(null)

// 数据集删除状态：按 datasetId 保存进度，进度由 dataheartbeat 上报
const deletingDatasets = ref({})

// 筛选弹窗显示状态
const filterDialogVisible = ref(false)
const isAutoFiltering = ref(false)
const autoFilterProgress = ref(0)
const allFiles = ref([])
const filteredFiles = ref([])

// 数据集详情弹窗显示状态
const detailDialogVisible = ref(false)
const datasetFiles = ref([])

// 数据集列表
const datasets = ref([])

const AUDIT_ST_SHOW_MAP = {
  1: { text: '确认', color: '#67C23A' },
  2: { text: '打回', color: '#F56C6C' },
  3: { text: '置零', color: '#909399' },
  4: { text: '丢弃', color: '#E6A23C' },
  5: { text: '未处理', color: '#909399' },
}

const openFileSelector = () => {
  importDialogVisible.value = true
  uploadFiles.value = []
  uploadProgress.value = 0
}

function handleSubmit(next) {
  // console.log('点击自动筛选按钮')
  startAutoFilter().then(() => {
    next()
  })
}

// 上传文件
const uploadDataset = async () => {
  // const files = document.getElementById('fileInput').files;
  if (uploadFiles.value.length === 0) {
    ElMessage.warning('请先选择文件');
    return;
  }

  // 直接使用上传的文件对象
  const fileObjects = uploadFiles.value
  // console.log(fileObjects)

  if (isImportDisabled.value) {
    return
  }
  isImportDisabled.value = true

  try {
    // 计算总大小，并重置本次上传进度
    totalSize = uploadFiles.value.reduce((sum, fileInfo) => sum + (fileInfo.file?.size || fileInfo.size), 0);
    uploadProgress.value = 0
    let sentBytes = 0

    const requestData = {
      operation: 'rawdataimport',
      uid: localStorage.getItem('uid') || '',
      params: {
        filecount: uploadFiles.value.length,
        size_all: totalSize,
        files: uploadFiles.value.map(fileInfo => ({
          filename: fileInfo.file?.name || fileInfo.name,
          type: fileInfo.file?.type?.split('/')[0] || fileInfo.type,
          size: fileInfo.file?.size || fileInfo.size,
          last_modified: fileInfo.file?.lastModified ? new Date(fileInfo.file.lastModified).toISOString() : new Date().toISOString()
        }))
      },
      authToken: localStorage.getItem('authToken') || ''
    }

    const response = await wsManager.sendMessage(requestData, '上传文件')
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error(response.params?.message || '上传请求失败')
      return
    }

    // 保存端口和网关信息
    const { port, gateway, session_id: sessionId } = response.params
    session_id = sessionId

    // 开始上传所有文件
    ElMessage.success('开始上传文件...')
    await Promise.all(fileObjects.map(file => 
        uploadFile(file, session_id, port, gateway, (bytes) => {
          sentBytes += bytes
          uploadProgress.value = totalSize > 0
            ? Math.min(100, (sentBytes / totalSize) * 100)
            : 0
        })
    ));
    
    uploadProgress.value = 100
    ElMessage.success('所有文件上传完成')
    importDialogVisible.value = false
  } catch (error) {
    console.error('上传出错:', error)
    ElMessage.error('上传失败')
  } finally {
    isImportDisabled.value = false
  }
}

const uploadFile = async (file, sessionId, port, gateway, onBytesSent = null) => {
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
  
  try {
    // 确保file是有效的File对象
    if (!file.arrayBuffer) {
      throw new Error('无效的文件对象');
    }

    // 验证文件对象是否支持arrayBuffer方法
    const fileObj = file.file || file;
    if (!fileObj.arrayBuffer) {
      throw new Error('文件对象不支持arrayBuffer方法');
    }
    
    const requestData = {
      session_id: sessionId,
      name: fileObj.name,
      size: fileObj.size,
      hash: await calculateHash(fileObj)
    }
    console.log("uploadFile, requestData=", requestData)
    // 发送文件元数据
    dataWs.send(JSON.stringify(requestData));

    // 分块上传
    let offset = 0;
    while (offset < file.size) {
      const chunk = file.slice(offset, offset + CHUNK_SIZE);
      dataWs.send(await chunk.arrayBuffer());
      if (onBytesSent) {
        onBytesSent(chunk.size)
      }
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

//导入子进程，在页面上对应按钮为导入进程
const labelTaskImportProcess = async (taskId) => {
  try {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.multiple = false;
    fileInput.accept = '.ismn';
    fileInput.style.display = 'none';
    document.body.appendChild(fileInput);
    
    // 触发文件选择对话框
    fileInput.click();
    
    // 处理文件选择
    fileInput.onchange = async () => {
      const files = Array.from(fileInput.files);
      if (files.length === 0) {
        ElMessage.warning('请选择文件');
        return;
      }
      
      // 确保文件存在，读取文件名称，目前只允许导入单个文件，这里取数组第一个元素
      const file = files[0]; // 
      const requestData = {
        operation: 'labeltask_import_process',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          name: file.name,
          size: file.size,
          task_id: taskId,
        }
      };
      
      let response = await wsManager.sendMessage(requestData, '任务进程导入');
      if (response.status !== ERR_CODE.SUCCESS) {
        ElMessage.error('请求后端回复异常')
        return; 
      } 
      
      ElMessage.success('开始上传文件...');
      const { port, gateway, session_id: sessionId } = response.params;
      session_id = sessionId;
      await uploadFile(file, session_id, port, gateway);
      ElMessage.success('开始上传文件完成');
      
      // 上传完成后，等待后端确认完成
      const uploadRequestData = {
        operation: 'labeltask_import_process_done',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          session_id: session_id,
        }
      };
      
      response = await wsManager.sendMessage(uploadRequestData, '导入子进程完成');
      if (response.status !== ERR_CODE.SUCCESS) {
        if (response.status === ERR_CODE.PROCESS_TASK_NOT_MATCH) {
          ElMessage.error('当前正在导入的子进程不是此任务的子进程')
        } else {
          ElMessage.error('请求后端回复异常')
        } 
        return; 
      }
      
      // 刷新任务详情
      updateTaskDetails(null, response);
    };
  } catch (error) {
    console.error('进程导入出错:', error);
    ElMessage.error('进程导入失败');
  }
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

const generateVideoThumbnail = async (file) => {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 128;
    canvas.height = 72;
    
    video.src = URL.createObjectURL(file);
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1, video.duration * 0.1);
    };
    
    video.onseeked = () => {
      // 计算视频宽高比并保持比例裁剪
      const videoAspect = video.videoWidth / video.videoHeight;
      const canvasAspect = canvas.width / canvas.height;
      let srcX = 0, srcY = 0, srcW = video.videoWidth, srcH = video.videoHeight;
      if (videoAspect > canvasAspect) {
        srcW = video.videoHeight * canvasAspect;
        srcX = (video.videoWidth - srcW) / 2;
      } else {
        srcH = video.videoWidth / canvasAspect;
        srcY = (video.videoHeight - srcH) / 2;
      }
      ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(video.src);
      resolve(canvas.toDataURL());
    };
  });
};

const generateImageThumbnail = async (file) => {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const maxWidth = 128 // 缩略图最大宽度
      const maxHeight = 72 // 缩略图最大高度
      const scale = Math.min(maxWidth / img.width, maxHeight / img.height)
      const canvas = document.createElement('canvas')
      canvas.width = img.width * scale 
      canvas.height = img.height * scale

      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      
      canvas.toBlob(blob => {
        resolve(URL.createObjectURL(blob))
      }, 'image/jpeg', 0.1) // 质量压缩到10%
    }
    img.src = URL.createObjectURL(new Blob([file], { type: file.type }))
  })
}

const handleFileSelect = (event) => {
  const files = Array.from(event.target.files)
  addFilesToUpload(files) 
}

// 添加文件到上传列表
const addFilesToUpload = async (files) => {
  // 过滤不符合命名规范的文件
  const validFiles = files.filter(file => {
    const fileName = file.name.split('.').slice(0, -1).join('.')
    const isValid = /^[\w\u4e00-\u9fa5]+$/.test(fileName)
    if (!isValid) {
      ElMessage.warning(`文件"${file.name}"命名不规范，仅允许数字、字母、中文和下划线`)
    }
    return isValid
  })
  
  selectedFiles.value = await Promise.all(validFiles.map(async (file) => {
    if (file.type.startsWith('video/')) {
      file.thumbnail = await generateVideoThumbnail(file)
    } else {
      file.thumbnail = await generateImageThumbnail(file)
    }
    return {
      file,
      name: file.name,
      size: file.size,
      type: file.type,
      url: URL.createObjectURL(file)
    }
  }))
  uploadFiles.value = validFiles
  // console.log(addFilesToUpload[0].url)
}

// 处理拖拽事件
const dragover = ref(false)
const handleDragOver = (event) => {
  event.preventDefault()
  dragover.value = true
}

const handleDragLeave = (event) => {
  event.preventDefault()
  dragover.value = false
}

const handleDrop = (event) => {
  event.preventDefault()
  dragover.value = false
  const files = Array.from(event.dataTransfer.files)
  if (files.length > 0) {
    addFilesToUpload(files)
  }
}

// 移除上传文件
const removeFile = (index) => {
  // 释放URL对象
  URL.revokeObjectURL(uploadFiles.value[index].url)
  uploadFiles.value.splice(index, 1)
}

// 显示标注任务详情
const handleGetTaskDetail = async (row) => {
  try {
    if (row.status === Constant.TASK_STATUS.DONE) {
      ElMessage.error('标注任务已经封包，无法查看详情')
      return
    }

    let response = {
      operation: 'labeltask_info',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: { 
        task_id: '1',
        task_brief: row.name,
        status: 1,
        task_total: 200,
        process_count: 2,
        process_list: [
          {
            process_id: "114514_1",
            subprocess_create_count: 1,
            process_status: 1,
            process_total: 100,
            process_status_count: [15,10,3,0,0,0,0,0,0,0]
          },
          {
            process_id: "114514_2",
            subprocess_create_count: 1,
            process_status: 1,
            process_total: 100,
            process_status_count: [15,10,3,0,0,0,0,0,0,0]
          }
        ]
      }
    }
    
    if (!Constant.ENV_TEST_MODE) {
      const requestData = {
        operation: 'labeltask_info',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || '',
        params: { task_id: row.id }
      } 
      response = await wsManager.sendMessage(requestData, '获取标注任务详情')
    } 

    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('请求标注任务详情失败')
      return
    }

    updateTaskDetails(row, response)
    taskDetailDialogVisible.value = true
    // console.log('请求任务列表详情数据', taskList.value) 
  } catch (error) {
    console.error('请求标注任务详情失败:', error)
    ElMessage.error('请求标注任务详情失败')
  }
}

// 模拟数据 
const taskData = ref({ 
  name: '测试数据包', 
  description: '这是一个测试数据包的描述', 
  total: 100, 
  distributed: 1,
  status: 0,
}) 

const processes = ref([ 
  { name: '进程1', approved: 30, empty:40, discarded: 30, total: 100}, 
  { name: '进程2', approved: 60, empty:40, discarded: 0, total: 100}, 
  { name: '进程3', approved: 90, empty:40, discarded: 20, total: 150}, 
])

// 删除标注任务 
const handleDeleteTask = async (row) => {
  try {
    isTaskDeleteDialogVisible.value = true
    deleteTaskId.value = row.id

  } catch (error) {
    console.error('请求标注任务详情失败:', error)
    ElMessage.error('请求标注任务详情失败')
  }
}

// 确认删除任务函数
const handleConfirmDeleteTask = async () => {
  if (taskDeleteInput.value !== '删除') {
    taskDeleteInput.value = '';
    ElMessage.error('请输入正确的确认信息');
    return
  } 
  
  isTaskDeleteDialogVisible.value = false;
  taskDeleteInput.value = '';
  let task_id = deleteTaskId.value
  deleteTaskId.value = ''
  
  const requestData = {
    operation: 'labeltask_delete',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: { task_id: task_id}
  }

  const response = await wsManager.sendMessage(requestData, '删除标注任务')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('删除标注任务失败')
    return
  }

  ElMessage.success('删除标注任务成功');
  updateTaskList(response, true) 
  // console.log('删除标注任务成功', taskList.value) 
}

// 派发任务 
const distributeTask = async () => {
  try {
    // 模拟回包数据
    let response = {
      operation: 'labeltask_create_process',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: { 
        task_id: '114514',
        process_url: "D:/process/114514/"
      }
    }
    
    // 判断 taskData.value.distributed 是否为自然数，并将其转为数字类型
    const distributedValue = Number(taskData.value.distributed);
    if (!Number.isInteger(distributedValue) || distributedValue <= 0) {
      ElMessage.warning('派发进程数量必须为大于0的整数');
      return;
    }

    if (!Constant.ENV_TEST_MODE) {
      const requestData = {
        operation: 'labeltask_create_process',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          task_id: taskData.value.id,
          process_count: distributedValue
        }
      };
      response = await wsManager.sendMessage(requestData, '派发任务')
    }

    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error(response.message || '任务派发失败');
      return
    }

    await ElMessageBox.alert(`进程已成功派发，请及时取走文件，文件路径为：${response.params.process_url}`, '提示', {
      confirmButtonText: '确定'
    });

    const requestData = {
      operation: 'labeltask_info',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: { task_id: taskData.value.id }
    };
    
    response = await wsManager.sendMessage(requestData, '获取标注任务详情');
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('请求标注任务详情失败')
      return
    }
    
    updateTaskDetails(null, response)
    // console.log('请求任务列表详情数据', taskList.value) 
  } catch (error) {
    console.error('任务派发出错:', error);
    ElMessage.error('任务派发失败');
  }
};

// 任务标注完成封包,封包的顺序: 1.子进程先封包 2.任务封包 
const completeSubpackage = async () => {
  try {
    // 模拟回包数据
    let response = {
      operation: 'labeltask_over',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: [
        { 
          task_id: '20250522172020',
          desc: '这他妈是一个新的标注任务，别寄吧看了',
          labelstatus: 2,
          name: '新的标注任务'
        }
      ]
    }
    
    if (!Constant.ENV_TEST_MODE) {
      const requestData = {
        operation: 'labeltask_over',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          task_id: taskData.value.id,
        }
      };
      response = await wsManager.sendMessage(requestData, '任务完成封包')
    }

    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error(response.message || '任务封包失败');
      return
    }
   
    // 封包完成后，更新任务状态为完成
    taskData.value.status = 2
    updateTaskList(response, true)
    taskDetailDialogVisible.value = false 
  } catch (error) {
    console.error('任务派发出错:', error);
    ElMessage.error('任务派发失败');
  }
};

const updateTaskDetails = (row, response) => {
  const { params } = response;

  // 如果row存在，则更新taskData
  if (row) {
    taskData.value = {
      ...taskData.value,
      id: row.id, 
      name: row.name,
      description: row.description,
      distributed: params.process_count || taskData.value.distributed,
      status: row.status,
    }
  }
  taskData.value.total = params.task_total || taskData.value.total; 
  taskData.value.status = params.task_status || taskData.value.status; 
  
  // 去重并更新processes
  const uniqueProcesses = [];
  const seen = new Set();
  
  params.process_list.forEach(process => {
    if (!seen.has(process.process_id)) {
      seen.add(process.process_id);
      let statusCounts = process.process_status_count || [0, 0, 0, 0, 0, 0, 0, 0, 100]
      let statusCountTotal = process.process_total || 100
      uniqueProcesses.push({
        name: process.process_id,
        total: statusCountTotal,
        status: process.process_status,
        process_status_count: statusCounts, 
        approved: statusCounts[0],
        empty: statusCounts[1],
        discarded: statusCounts[2],
        distributing: statusCounts[3],
        others: statusCountTotal - statusCounts[0] - statusCounts[1] - statusCounts[2] - statusCounts[3]
      });
    }
  });
  
  processes.value = uniqueProcesses;
};

const dataPackageDialogVisible = ref(false)
const dataPackageList = ref([])
const selectedDataPackages = ref([])

const handleCreate = async () => {
  try {
    // 模拟回包数据 
    let response = {
      operation: 'get_labeldata',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: [
        { id: 1, size: 114514, attribute: 'imageonly', last_modified: '2024-08-02T12:00:00Z' },
        { id: 2, size: 114514, attribute: 'videoonly', last_modified: '2024-08-02T12:00:00Z' }
      ]
    }
    if (!Constant.ENV_TEST_MODE) {
      const requestData = {
        operation: 'get_labeldata',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || ''
      } 
      response = await wsManager.sendMessage(requestData, '获取数据包')
    }
    
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('获取数据包失败')
      return
    }

    dataPackageList.value = response.params.map(pkg => ({
      id: pkg.id,
      size: pkg.size,
      attribute: pkg.attribute,
      lastModified: pkg.last_modified
    }))
    dataPackageDialogVisible.value = true
  } catch (error) {
    console.error('获取数据包出错:', error)
    ElMessage.error('获取数据包失败')
  }
}

// 刷新任务列表
const updateTaskList = (response, clear) => { 
  // 过滤掉已存在的任务ID
  console.log('updateTaskList, response', response) 
  if (clear) {
    taskList.value = []; // 清空任务列表
  } 
  
  const newTasks = response.params.filter(task => 
    !taskList.value.some(t => t.id === task.id)
  ).map(task => ({
    id: task.id, 
    name: task.name, 
    description: task.desc, 
    status: task.labelstatus 
  }));
  
  taskList.value = taskList.value.concat(newTasks);
 
  // 在获取任务列表后初始化 
  taskList.value.forEach(task => { 
    if (!rowButtonStatesNew.value[task.id]) { 
      rowButtonStatesNew.value[task.id] = {} 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'annotate') 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'delete') 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'pack') 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'share') 
    } 
  }) 
 }

const taskForm = ref({
  name: '',
  desc: ''
})

const handleConfirmSelection = async () => {
  try {
    if (!taskForm.value.name || !taskForm.value.desc ) {
       ElMessage.warning('任务名称或任务描述为空，请填写完整') 
       return 
     }
     
     // 校验任务名称和描述的特殊字符
     const regex = /^[\w\u4e00-\u9fa5]+$/;
     if (!regex.test(taskForm.value.name)) {
       ElMessage.warning('任务名称只能包含中文、字母、数字和下划线');
       return;
     }
     
     if (!regex.test(taskForm.value.desc)) {
       ElMessage.warning('任务描述只能包含中文、字母、数字和下划线');
       return;
     }
    
    // 模拟回包数据
    let response = {
      operation: 'newlabel_confirm',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: [
        { id: 5, name: 'eee', desc: 'rsp-desc-eee', lablestatus: 'unlabeled' },
        { id: 6, name: 'fff', desc: 'rsp-desc-fff', lablestatus: 'labeling' }
      ]
    }
    if (!Constant.ENV_TEST_MODE) {
      const requestData = {
        operation: 'newlabel_confirm',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || '',
        params: {
          name: taskForm.value.name,
          desc: taskForm.value.desc,
          datalist: selectedDataPackages.value.map(id => ({ id }))
        }
      }
      response = await wsManager.sendMessage(requestData, '创建标注任务')
    }

    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('创建标注任务失败')
      return 
    }

    updateTaskList(response)
    dataPackageDialogVisible.value = false
    ElMessage.success('创建标注任务成功')
  } catch (error) {
    console.error('创建标注任务出错:', error)
    ElMessage.error('创建标注任务失败')
  }
}

const updateScrollPosition = () => {
  const container = document.querySelector('.thumbnails-container');
  const thumbnail = document.querySelectorAll('.thumbnail')[reviewData.value.currentImageIndex];
  if (container && thumbnail) {
    const containerWidth = container.offsetWidth;
    const thumbnailLeft = thumbnail.offsetLeft;
    const thumbnailWidth = thumbnail.offsetWidth;
    container.scrollTo({
      left: thumbnailLeft - (containerWidth / 2) + (thumbnailWidth / 2),
      behavior: 'smooth'
    });
  }
}

// 处理缩略图点击事件
const selectImage = (index) => {
  reviewData.value.currentImageIndex = index
  resetZoom()
  nextTick(() => {
    updateScrollPosition()
  });
}

// 处理图片审核操作
const handleImageReview = async (op) => {
  try {
    const currentImage = reviewData.value.images[reviewData.value.currentImageIndex]
    const auditData = AUDIT_OP[op]
    if (!auditData) {
      console.error('无效的审核操作类型:', op)
      return
    }

    const requestData = {
      operation: 'labeltask_audit_confirm',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: {
        task_id: reviewData.value.taskId, 
        process_id: reviewData.value.processId,
        image_id: currentImage.name,
        audit_strategy: auditData.action 
      }
    } 
    
    // 根据操作类型更新图片状态
    const response = await wsManager.sendMessage(requestData, '处理图片审核操作');
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('请求图片审核失败')
      return
    }

    // 更新数据，当前图片索引+1
    currentImage.status = auditData.status;
    currentImage.auditStatus = auditData.action;
    if (reviewData.value.currentImageIndex < reviewData.value.images.length - 1) {
      reviewData.value.currentImageIndex++ 
      resetZoom()

      // 计算并设置缩略图滚动位置
      nextTick(() => {
        updateScrollPosition()
      });
    }
  } catch (error) {
    console.error('审核图片失败:', error)
    ElMessage.error('审核图片失败')
  } 
}

// 请求显示审核内容
const reqAuditContent = async (task, process) => {
  try {
    const requestData = {
      operation: 'labeltask_audit',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: { 
        task_id: task.id, 
        process_id: process.name
      }
    }

    let response = await wsManager.sendMessage(requestData, '请求审核内容')
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('请求审核内容失败')
      return
    }

    isPageDMDisabled.value = true
    isAuditProcessVisible.value = true 
    auditProcess.value = 0 
  } catch (error) {
    console.error('请求审核出错:', error);
    ElMessage.error('请求审核失败')
  }
}

// 请求显示审核内容，刷新进度
const handleAuditContentProcessUpdate = (response) => {
  auditProcess.value = response.params.process
}

// 请求显示审核内容，回复完成
const handleAuditContentGenerateDone = async (response) => {
  try {
    // 页面恢复可用，关闭进度条
    isPageDMDisabled.value = false 
    isAuditProcessVisible.value = false 
    
    const { port, gateway, task_id, process_id, process_total, process_image_list } = response.params;
    const serverIp = await fetch('/config.xml').then(res => res.text()).then(str => (new DOMParser()).parseFromString(str, 'text/xml').querySelector('ip').textContent);
    const baseUrl = `http://${serverIp}:${port}${gateway}`;

    // 清空当前审核文件列表 
    reviewData.value = {
      taskId: task_id,
      processId: process_id,
      imageTotal: process_total, // 意思为图片总数
      currentImageIndex: 0,
      images : process_image_list.map(file => ({
        name: file.name,
        thumbUrl: `${baseUrl}/${file.thumb}`,
        originalUrl: `${baseUrl}/${file.original}`,
        auditStatus: file.audit_status
      }))
    }
  
    let process = processes.value.find(p => p.name === response.params.process_id);
    if (!process) {
      console.error('未找到对应的进程:', response.params.process_id);
      return;
    }

    // 显示审核弹窗逻辑
    currentProcess.value = process
    reviewDialogVisible.value = true
  } catch (error) {
    console.error('请求审核出错:', error);
    ElMessage.error('请求审核失败');
  }
}

// 处理审核任务操作
const handleReviewAction = async (action) => {
  try {
    let requestData = { 
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    let response = {} 
    
    switch(action) {
      case 'temporaryLeave':
        requestData.operation = 'labeltask_audit_leave'
        console.log("reviewData=", reviewData) 
        requestData.params = { 
          task_id: reviewData.value.taskId,
          process_id: reviewData.value.processId
        }
        response = await wsManager.sendMessage(requestData, '审核暂离');
        if (response.status !== ERR_CODE.SUCCESS) {
          ElMessage.error('请求审核暂离详情失败')
          return
        }
        
        updateTaskDetails(null, response)
        reviewDialogVisible.value = false
        break

      case 'redistribute':
        requestData.operation = 'labeltask_audit_recreate'
        requestData.params = { 
          task_id: reviewData.value.taskId,
          process_id: reviewData.value.processId
        }
      
        isPageDMDisabled.value = true 
        response = await wsManager.sendMessage(requestData, '重新派发');
        isPageDMDisabled.value = false 
        if (response.status !== ERR_CODE.SUCCESS) {
          ElMessage.error('请求标注任务详情失败')
          return
        }
        
        await ElMessageBox.alert(`重新派发完成，请及时取走文件，文件路径为：${response.params.process_url}`, '提示', {
          confirmButtonText: '确定'
        });
        
        updateTaskDetails(null, response)
        break

      case 'complete':
        requestData.operation = 'labeltask_audit_done'
        requestData.params = { 
          task_id: reviewData.value.taskId,
          process_id: reviewData.value.processId
        }
        
        response = await wsManager.sendMessage(requestData, '子进程完成并封包');
        if (response.status !== ERR_CODE.SUCCESS) {
          ElMessage.error('请求子进程完成并封包失败')
          return
        }
        
        ElMessage.success('请求子进程完成并封包成功')
        updateTaskDetails(null, response)
        reviewDialogVisible.value = false
        break
    }
  } catch (error) {
    console.error('审核页面操作出错:', error);
    ElMessage.error('审核页面操作失败');
  } finally {
    isPageDMDisabled.value = false
  }
}

// 打开文件选择器
const fileInputRef = ref(null)

// 按钮列表定义
const buttonList = ['home', 'user', 'dataImport', 'dataManage', 'dataAnnotation', 'annotate', 'delete', 'share']
const buttonStates = ref({})
buttonList.forEach(buttonName => {
  MouseEvent.initButtonData(buttonStates.value, buttonName)
})

// 每行操作按钮状态
const rowButtonStatesNew = ref({})

// 标注任务列表弹窗显示状态
const taskListDialogVisible = ref(false)
// 标注任务列表数据
const taskList = ref([])

// 鼠标点击获取标注任务列表
const getAnnotationList = async () => {
  try {
    // 模拟回包数据 
    let response = {
      operation: 'get_labellist',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      status: 1,
      params: [
        { id: 1, name: 'aaa', desc: 'rsp-desc-aa1', labelstatus: 0 },
        { id: 2, name: 'bbb', desc: 'rsp-desc-bb2', labelstatus: 1 },
        { id: 3, name: 'ccc', desc: 'rsp-desc-cc3', labelstatus: 2 },
        { id: 4, name: 'ddd', desc: 'rsp-desc-dd4', labelstatus: 2 }
      ]
    }
    if (!Constant.ENV_TEST_MODE) {
      const requestData = {
        operation: 'get_labellist',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || ''
      }
      response = await wsManager.sendMessage(requestData, '获取标注任务列表')
    }
    
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('请求标注任务列表失败')
      return
    }

    updateTaskList(response)
    taskListDialogVisible.value = true
    // console.log('任务列表数据', taskList.value) 
  } catch (error) {
    console.error('请求标注任务列表失败:', error)
    ElMessage.error('请求标注任务列表失败')
  }
}

// 获取当前时间
const currentTime = ref('')

// WebSocket连接状态
const wsConnected = ref(false)

// 初始化WebSocket连接
let activeMessageWs = null

const attachMessageHandler = () => {
  if (!wsManager.ws || activeMessageWs === wsManager.ws) {
    return
  }
  if (activeMessageWs) {
    activeMessageWs.removeEventListener('message', messageHandler)
  }
  wsManager.ws.addEventListener('message', messageHandler)
  activeMessageWs = wsManager.ws
}

const handleWsOpen = () => {
  wsConnected.value = true
  attachMessageHandler()
}

const initWebSocket = async () => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    wsConnected.value = true

    // 连接建立后再挂载消息监听，避免直接访问本页面时错过心跳
    attachMessageHandler()
  } catch (error) {
    console.error('WebSocket连接失败:', error)
  }
}

const handleDataHeartbeat = (response) => {
  // console.log('收到心跳包:', response)
  // 转换数据格式
  const incoming = response.params.map(item => ({
    datasetId: item.id,
    name: item.id,
    status: item.status,
    progress: item.progress,
    lastModified: item.last_modified,
    size: item.size,
    attribute: item.attribute
  }))

  // 正在删除的数据集即使已从后端列表移除，也先保留卡片，等进度条走到100%后由前端移除
  const deletingIds = new Set(Object.keys(deletingDatasets.value))
  if (deletingIds.size > 0) {
    const incomingIds = new Set(incoming.map(item => item.datasetId))
    const retained = datasets.value.filter(item =>
      deletingIds.has(item.datasetId) && !incomingIds.has(item.datasetId)
    )
    datasets.value = [...incoming, ...retained]
  } else {
    datasets.value = incoming
  }

  // 检查当前数据集ID是否匹配
  if (currentDataset.value && filterDialogVisible.value) {
    const dataset = datasets.value.find(d => d.datasetId === currentDataset.value.datasetId)
    if (dataset && (dataset.status === 'autofiltering' || dataset.status === 'autofiltered') ) {
      autoFilterProgress.value = dataset.progress
    } else {
      autoFilterProgress.value = 0
    }
  }
}

// 处理单个数据集的删除进度（由 dataheartbeat 携带）
const handleDeleteProgress = (state) => {
  if (!state || !state.dataset_id) {
    return
  }

  const datasetId = state.dataset_id
  const item = deletingDatasets.value[datasetId]
  if (!item || item.token !== state.token) {
    return
  }

  item.progress = Math.min(100, Math.max(0, Number(state.progress) || 0))
  item.message = state.message || item.message

  if (state.status === 'scanning' || state.status === 'deleting') {
    item.status = state.status
    return
  }

  if (state.status === 'done') {
    item.progress = 100
    item.status = 'done'
    if (item.removalScheduled) {
      return
    }
    item.removalScheduled = true
    ElMessage.success(state.message || `数据集 ${datasetId} 删除完成`)
    // 让红色进度条先走完并停留一小段时间，再移除卡片
    setTimeout(() => {
      datasets.value = datasets.value.filter(dataset => dataset.datasetId !== datasetId)
      delete deletingDatasets.value[datasetId]
    }, 500)
    return
  }

  if (state.status === 'failed') {
    if (item.notified) {
      return
    }
    item.notified = true
    ElMessage.error(state.message || `数据集 ${datasetId} 删除失败`)
    delete deletingDatasets.value[datasetId]
  }
}

const getDatasetDeleteState = (datasetId) => deletingDatasets.value[datasetId]

const isDatasetDeleting = (datasetId) => {
  const state = getDatasetDeleteState(datasetId)
  return !!state && state.status !== 'failed'
}

const getDatasetDisplayProgress = (dataset) => {
  const state = getDatasetDeleteState(dataset.datasetId)
  return state ? state.progress : dataset.progress
}

const getDatasetProgressText = (dataset) => {
  const state = getDatasetDeleteState(dataset.datasetId)
  if (!state) {
    return `${Math.floor(dataset.progress)}%`
  }
  if (state.status === 'done') {
    return '删除完成'
  }
  return `删除中 ${Math.floor(state.progress)}%`
}

// 添加WebSocket消息监听
const messageHandler = (event) => {
  const response = JSON.parse(event.data)
  // console.log('收到消息:', response.operation) 
  if (response.operation === 'dataheartbeat') {
    handleDataHeartbeat(response)
    if (response.delete_progress) {
      handleDeleteProgress(response.delete_progress)
    }
  } else if (response.operation === 'processheartbeat') {
    handleAuditContentProcessUpdate(response)
  } else if (response.operation === 'labeltask_audit_generate_done') {
    handleAuditContentGenerateDone(response)
  }
}

let timeInterval = null

onMounted(() => {
  systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

  // 更新时间
  Common.updateTime(currentTime)
  timeInterval = setInterval(() => Common.updateTime(currentTime), 1000)

  document.addEventListener('click', handleDocumentClick)
  wsManager.addEventListener('open', handleWsOpen)
  initWebSocket()

  // Initialize button states for all tasks
  taskList.value.forEach(task => {
    if (!rowButtonStatesNew.value[task.id]) { 
      rowButtonStatesNew.value[task.id] = {} 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'annotate') 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'delete') 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'pack') 
      MouseEvent.initButtonData(rowButtonStatesNew.value[task.id], 'share') 
    } 
  })
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  if (timeInterval) {
    clearInterval(timeInterval)
    timeInterval = null
  }
  // 移除WebSocket消息监听
  wsManager.removeEventListener('open', handleWsOpen)
  if (activeMessageWs) {
    activeMessageWs.removeEventListener('message', messageHandler)
    activeMessageWs = null
  }
})

const handleDocumentClick = (event) => {
  if (contextMenuCtrl.value.visible && !event.target.closest('.context-menu')) {
    contextMenuCtrl.value.visible = false
  }
}

// 获取状态图标路径
const getStatusIcon = (status) => {
  switch(status) {
    case 'new':
    case 'importing':
    case 'imported':
    case 'formating':
      return '/pic/dataManagement/未处理.png'
    case 'formated':
    case 'autofiltering':
    case 'autofiltered':
      return '/pic/dataManagement/已格式化.png'
    case 'filtered':
      return '/pic/dataManagement/已完成筛选.png'
    default:
      return '/pic/dataManagement/未处理.png'
  }
}

// 显示右键菜单
const showContextMenu = (event, dataset) => {
  event.preventDefault()
  currentDataset.value = dataset
  contextMenuPosition.value = { x: event.clientX, y: event.clientY }
  contextMenuCtrl.value.visible = true

  let status = dataset.status
  contextMenuCtrl.value.formatDisable = status !== 'imported'
  contextMenuCtrl.value.startFilterDisable = status !== 'formated' && status !== 'autofiltering' && status !== 'autofiltered'
  console.log("contextMenuCtrl=", contextMenuCtrl.value)
}

// 删除当前选中的单个数据集
const deleteCurrentDataset = async () => {
  contextMenuCtrl.value.visible = false

  const dataset = currentDataset.value
  if (!dataset) {
    ElMessage.error('未选择数据集')
    return
  }

  const datasetId = dataset.datasetId
  if (deletingDatasets.value[datasetId]) {
    ElMessage.warning(`数据集 ${datasetId} 正在删除`)
    return
  }
  if (Object.keys(deletingDatasets.value).length > 0) {
    ElMessage.warning('当前有数据集正在删除，请稍后再试')
    return
  }

  try {
    await ElMessageBox.confirm(
      `确认删除数据集 ${datasetId}？该数据集的原始数据、格式化数据、筛选数据、缩略图缓存和元数据都会被删除，且不可恢复。`,
      '删除确认',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger'
      }
    )
  } catch (error) {
    return
  }

  const token = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  deletingDatasets.value[datasetId] = {
    token,
    progress: 0,
    status: 'scanning',
    message: '正在统计待删除数据...',
    removalScheduled: false,
    notified: false
  }

  try {
    const response = await wsManager.sendMessage({
      operation: 'rawdatadelete',
      authToken: localStorage.getItem('authToken') || '',
      uid: localStorage.getItem('uid') || '',
      params: { id: datasetId, token }
    }, `删除数据集 ${datasetId}`)

    if (response.status !== ERR_CODE.SUCCESS) {
      delete deletingDatasets.value[datasetId]
      ElMessage.error(response.params?.message || '删除请求失败')
      return
    }

    const state = deletingDatasets.value[datasetId]
    if (state) {
      state.message = response.params?.message || state.message
    }
  } catch (error) {
    console.error('删除数据集请求出错:', error)
    delete deletingDatasets.value[datasetId]
    ElMessage.error('删除请求出错')
  }
}

const formatDataset = async () => {
  if (contextMenuCtrl.value.formatDisable) {
    alert('当前状态不允许格式化') 
    return 
  }
  
  contextMenuCtrl.value.visible = false
  try {
    const response = await wsManager.sendMessage({
      operation: 'format',
      authToken: localStorage.getItem('authToken') || '',
      uid: localStorage.getItem('uid') || '',
      params: { id: currentDataset.value.datasetId },
    }); 
    
    if (response.status === ERR_CODE.SUCCESS) {
      ElMessage.success('格式化请求已发送');
    } else {
      ElMessage.error('格式化请求失败');
    }
  } catch (error) {
    console.error('格式化请求出错:', error);
    ElMessage.error('格式化请求出错');
  }
};

const baseUrl = ref('');
const startFilter = async () => {
  if (contextMenuCtrl.value.startFilterDisable) {
    alert('当前状态不允许自动筛选') 
    return 
  }
  
  autoFilterProgress.value = 0;
  contextMenuCtrl.value.visible = false
  filterDialogVisible.value = true;
  allFiles.value = [];
  filteredFiles.value = [];
  try {
    const requestData = {
      operation: 'filter',
      authToken: localStorage.getItem('authToken') || '',
      uid: localStorage.getItem('uid') || '',
      params: { id: currentDataset.value.datasetId }
    }  
    
    const response = await wsManager.sendMessage(requestData, '开始筛选');
    currentDataset.value.status = 'autofiltering';

    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('筛选请求失败');
      return
    } 
    
    const serverIp = await fetch('/config.xml').then(res => res.text()).then(str => (new DOMParser()).parseFromString(str, 'text/xml').querySelector('ip').textContent);
    baseUrl.value = `http://${serverIp}:${response.params.port}${response.params.gateway}`;
    allFiles.value = response.params.filelist.map(file => ({
      ...file,
      url: `${baseUrl.value}/${file.thumb}`,
    }));
    ElMessage.success('筛选请求已发送');
  } catch (error) {
    console.error('筛选请求出错:', error);
    ElMessage.error('筛选请求出错');
  }
};

const moveAllSelectedToFiltered = () => {
  const selectedFiles = allFiles.value.filter(file => file.selected);
  filteredFiles.value = [...filteredFiles.value, ...selectedFiles];
  allFiles.value = allFiles.value.filter(file => !file.selected);
};

const moveAllSelectedToUnfiltered = () => {
  const selectedFiles = filteredFiles.value.filter(file => file.selected);
  allFiles.value = [...allFiles.value, ...selectedFiles];
  filteredFiles.value = filteredFiles.value.filter(file => !file.selected);
};

const toggleFileSelection = (file, list) => {
  file.selected = !file.selected;
};

const startAutoFilter = async () => {
  try {
    isAutoFiltering.value = true;
    const requestData = {
      operation: 'autofilter',
      uid: localStorage.getItem('uid') || '',
      params: { id: currentDataset.value.datasetId },
      authToken: localStorage.getItem('authToken') || ''
    }
    const response = await wsManager.sendMessage(requestData);
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('自动筛选失败');
      return
    }
    
    const serverIp = await fetch('/config.xml').then(res => res.text()).then(str => (new DOMParser()).parseFromString(str, 'text/xml').querySelector('ip').textContent);
    baseUrl.value = `http://${serverIp}:${response.params.port}${response.params.gateway}`;
    // alert(response.status)
    allFiles.value = response.params.filelist.unfiltered.map(file => ({
      ...file,
      url: `${baseUrl.value}/${file.thumb}`
    }));
    filteredFiles.value = response.params.filelist.filtered.map(file => ({
      ...file,
      url: `${baseUrl.value}/${file.thumb}`
    }));
    // 更新进度条及数据集状态
    const dataset = datasets.value.find(d => d.datasetId === currentDataset.value.datasetId);
    if (dataset) {
      autoFilterProgress.value = 100;
      // dataset.status = 'autofiltered'; // 设置状态为已筛选完成
      currentDataset.value.status = 'autofiltered'; // 更新当前数据集状态
    }
    console.log("dataset.status :", dataset.status)
    ElMessage.success('自动筛选完成');
  } catch (error) {
    console.error('自动筛选出错:', error);
    ElMessage.error('自动筛选出错');
  } finally {
    isAutoFiltering.value = false;
  }
};

const confirmFilter = async () => {
  try {
    const requestData = {
      operation: 'filtered',
      uid: localStorage.getItem('uid') || '',
      params: {
        packageid: currentDataset.value.datasetId,
        unfiltered: allFiles.value.map(f => ({
          name: f.name,
          thumb: f.thumb,
          original: f.original
        })),
        filtered: filteredFiles.value.map(f => ({
          name: f.name,
          thumb: f.thumb,
          original: f.original
        }))
      },
      authToken: localStorage.getItem('authToken') || ''
    }
    const response = await wsManager.sendMessage(requestData, '确定筛选结果');
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('筛选结果保存失败');
      return 
    }

    ElMessage.success('筛选结果已保存');
    filterDialogVisible.value = false;
  } catch (error) {
    console.error('筛选结果保存出错:', error);
    ElMessage.error('筛选结果保存出错');
  } finally {
    filterDialogVisible.value = false;
  }
}

// 返回主页
const goToHome = () => {
  router.push('/')
}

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
        </div> -->
      <!-- </div> -->
    </div>

    <!-- 主要内容区域 -->
    <div class="main-content">
      <!-- 顶部栏 -->
      <div class="top-bar">
        <div class="system-name" style="margin-left: 20px;">{{ systemName }}</div>
        <div class="home-button"
             @mouseenter="MouseEvent.onEnterButton(buttonStates, 'home')"
             @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'home')"
             @mousedown="MouseEvent.onDownButton(buttonStates, 'home')"
             @mouseup="MouseEvent.onUpButton(buttonStates, 'home')"
             @click="goToHome">
          <img :src="`/pic/dataManagement/首页-${buttonStates.home.typeCN}.png`" alt="首页">
        </div>
        <div class="current-time" style="margin-right: 20px;">{{ currentTime }}</div>
        <div class="avatar">
          <el-avatar> admin</el-avatar>
        </div>
      </div>
      <div class="content-area">
        <!-- 数据集管理区域 -->
        <div class="dataset-management">
          <div class="title-area">
            <!-- 数据导入按钮 -->
            <div class="data-import-button"
                @mouseenter="MouseEvent.onEnterButton(buttonStates, 'dataImport')"
                @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'dataImport')"
                @mousedown="MouseEvent.onDownButton(buttonStates, 'dataImport')"
                @mouseup="MouseEvent.onUpButton(buttonStates, 'dataImport')"
                @click="openFileSelector"
                style="margin-top: 20px; margin-left: 10px;">
                <div>
                  <div style="white-space: nowrap; display: flex; align-items: center; gap: 8px;">
                    <el-icon :style="{ fontSize: '24px'}"><ElIcons.FolderAdd/></el-icon>
                    <span>数据导入</span>
                  </div>
                </div>
            </div>

            <!-- 标注任务列表按钮 -->
            <div class="data-import-button"style=" margin-top: 20px; margin-left: 0px;"
                @mouseenter="MouseEvent.onEnterButton(buttonStates, 'dataAnnotation')"
                @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'dataAnnotation')"
                @mousedown="MouseEvent.onDownButton(buttonStates, 'dataAnnotation')"
                @mouseup="MouseEvent.onUpButton(buttonStates, 'dataAnnotation')"
                @click="getAnnotationList">
                <div>
                  <div style="white-space: nowrap; display: flex; align-items: center; gap: 8px;">
                    <el-icon :style="{ fontSize: '24px'}"><ElIcons.List /></el-icon>
                    <span>标注任务列表</span>
                  </div>
                </div>
            </div>

            <!-- 状态图标说明 -->
            <div class="status-legend" style="white-space: nowrap; overflow-x: hidden;">
              <div class="legend-item" style="display: inline-flex;">
                <img src="/pic/dataManagement/未处理.png" alt="未处理">
                <span>未处理</span>
              </div>
              <div class="legend-item" style="display: inline-flex;">
                <img src="/pic/dataManagement/已格式化.png" alt="已格式化">
                <span>已格式化</span>
              </div>
              <div class="legend-item" style="display: inline-flex;">
                <img src="/pic/dataManagement/已完成筛选.png" alt="已完成筛选">
                <span>已完成筛选</span>
              </div>
            </div>
          </div>
          
          <!-- 分隔线，通过设置 margin-top 减少与上面元素的间距 -->
          <el-divider style="margin-top: -5px;" />
          
          <!-- 数据集列表 -->
          <div class="dataset-list">
            <div v-for="dataset in datasets" :key="dataset.datasetId" class="dataset-card"
                @contextmenu="showContextMenu($event, dataset)">
              <div class="dataset-image">
                <img src="/pic/dataManagement/数据集.png" alt="数据集">
                <img :src="getStatusIcon(dataset.status)" alt="状态" class="status-icon">
              </div>
              <div class="dataset-info">
                <div class="dataset-name">{{ dataset.name }}</div>
                <div class="progress-bar" :class="{ 'deleting': isDatasetDeleting(dataset.datasetId) }">
                  <div class="progress" :class="{ 'delete-progress': isDatasetDeleting(dataset.datasetId) }"
                       :style="{ width: getDatasetDisplayProgress(dataset) + '%' }"></div>
                </div>
                <div class="progress-text" :class="{ 'deleting': isDatasetDeleting(dataset.datasetId) }">
                  {{ getDatasetProgressText(dataset) }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

    <!-- 右键菜单 -->
    <div v-if="contextMenuCtrl.visible" class="context-menu" :style="{ top: contextMenuPosition.y + 'px', left: contextMenuPosition.x + 'px' }">
      <div class="context-menu-item" :class="{ 'disabled': contextMenuCtrl?.formatDisable }" @click="formatDataset" @click.stop>
        格式化
      </div>
      <div class="context-menu-item" :class="{ 'disabled': contextMenuCtrl?.startFilterDisable }" @click="startFilter" @click.stop>
        开始筛选
      </div>
      <div class="context-menu-item danger" @click="deleteCurrentDataset" @click.stop>
        删除
      </div>
      <!-- <div class="context-menu-item" @click="viewOriginalData" :class="{ 'disabled': ['importing', 'formating', 'autofiltering'].includes(currentDataset?.status) }">查看原始数据</div> -->
    </div>

    <!-- 隐藏的文件输入 -->
    <input ref="fileInputRef" type="file" multiple accept="image/*,video/*,audio/*" style="display: none;" @change="handleFileSelect"/>

    <!-- 数据筛选弹窗 -->
    <div v-if="filterDialogVisible" class="filter-dialog">
      <div class="filter-dialog-header">
        <span style="margin-left: 5px;">数据筛选</span>
        <button class="close-button" @click="filterDialogVisible = false">×</button>
      </div>
      
      <div class="auto-filter-section">
        <!-- <button class="auto-filter-button" @click="startAutoFilter" :disabled="isAutoFiltering">自动筛选</button> -->
        <el-button class="auto-filter-button" type="primary" v-bLoading="(next) => handleSubmit(next)" :disabled="currentDataset.value?.status === 'autofiltered'">自动筛选</el-button>
        <div class="progress-bar-container">
          <div class="progress-bar">
            <div class="progress" :style="{ width: autoFilterProgress + '%' }"></div>
          </div>
          <span class="progress-text">{{ Math.floor(autoFilterProgress) }}%</span>
        </div>
      </div>
      
      <div class="transfer-container">
        <div class="transfer-panel">
          <div class="panel-header">未筛选文件（{{ allFiles.length }} 个）</div>
          <el-scrollbar class="file-list-scroll" max-height="500px">
            <div class="file-list">
              <div v-for="file in allFiles" :key="file.name" class="file-item" :class="{ 'selected': file.selected }" @click="toggleFileSelection(file, allFiles)">
                <img :src="file.url" alt="缩略图">
                <div class="file-name">{{ file.name }}</div>
              </div>
            </div>
          </el-scrollbar>
        </div>
        <div class="transfer-buttons">
          <div style="margin-bottom: 60px;"></div>
          <el-icon @click="moveAllSelectedToFiltered"><ElIcons.DArrowRight /></el-icon>
          <div style="margin-bottom: 20px;"></div>
          <el-icon @click="moveAllSelectedToUnfiltered"><ElIcons.DArrowLeft /></el-icon>
        </div>
        <div class="transfer-panel">
          <div class="panel-header">已筛选文件（{{ filteredFiles.length }} 个）</div>
          <el-scrollbar class="file-list-scroll" max-height="500px">
            <div class="file-list">
              <div v-for="file in filteredFiles" :key="file.name" class="file-item" :class="{ 'selected': file.selected }" @click="toggleFileSelection(file, filteredFiles)">
                <img :src="file.url" alt="缩略图">
                <div class="file-name">{{ file.name }}</div>
              </div>
            </div>
          </el-scrollbar>
        </div>
      </div>
      
      <div class="filter-dialog-footer">
        <button class="confirm-button" @click="confirmFilter">确定</button>
      </div>
    </div>
    
    <el-dialog v-model="dataPackageDialogVisible" title="选择数据包" width="40%"> 
       <el-form :model="taskForm" label-width="80px">
         <el-form-item label="任务名称" required>
           <el-input v-model="taskForm.name" placeholder="请输入任务名称" maxlength="50" show-word-limit />
         </el-form-item>
         <el-form-item label="任务描述" required>
           <el-input v-model="taskForm.desc" type="textarea" placeholder="请输入任务描述" maxlength="200" show-word-limit />
         </el-form-item>
       </el-form>
       <el-table :data="dataPackageList" @selection-change="(val) => selectedDataPackages = val.map(p => p.id)"> 
         <el-table-column type="selection" width="55"/> 
         <el-table-column prop="id" label="数据包ID" width="150"/> 
         <el-table-column prop="size" label="大小" width="120"/> 
         <el-table-column prop="attribute" label="数据类型" width="150"> 
           <template #default="{ row }"> 
             {{ { imageonly: '图片', videoonly: '视频', imageandvideo: '图片、视频'}[row.attribute] || row.attribute }} 
           </template> 
         </el-table-column> 
         <el-table-column prop="last_modified" label="最后修改时间" width="200"> 
           <template #default="{ row }"> 
             {{ new Date(row.last_modified).toLocaleString() }} 
           </template> 
         </el-table-column> 
       </el-table> 
       <div class="dialog-footer"> 
         <el-button @click="dataPackageDialogVisible = false">取消</el-button> 
         <el-button type="primary" @click="handleConfirmSelection">确定</el-button> 
       </div> 
     </el-dialog>

    <el-dialog v-model="taskListDialogVisible" title="标注任务列表" width="70%">
      <div class="task-list-container">
        <div class="task-list-header" style="display: flex; justify-content: flex-start;">
          <el-button type="primary" @click="handleCreate">新建</el-button>
        </div>
        <el-table :data="taskList" style="width: 100%" border>
          <el-table-column prop="id" label="序号" width="80" align="left" header-align="center" />
          <el-table-column prop="name" label="标注任务" width="180" align="left" header-align="center" />
          <el-table-column prop="description" label="描述" align="left" header-align="center" />
          <el-table-column prop="status" label="状态" width="100" align="left" header-align="center" >
            <template #default="{ row }">
              <el-button :type="Constant.TASK_STATUS_IMAGE_MAP[row.status].button_type" round>{{ Constant.TASK_STATUS_IMAGE_MAP[row.status].text }}</el-button>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="240" align="left" header-align="center">
            <template #default="{ row }">
              <div style="display: flex; gap: 40px; margin-top: 8px; margin-left: 15px;">
                <div class="operation-annotation-button" 
                  @click="handleGetTaskDetail(row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStatesNew, 'annotate', row.id)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStatesNew, 'annotate', row.id)">
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStatesNew[row.id]['annotate'].color }"><ElIcons.Edit /></el-icon>
                </div>
                <div class="operation-copy-button"
                  @click="handleDeleteTask(row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStatesNew, 'delete', row.id)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStatesNew, 'delete', row.id)">
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStatesNew[row.id]['delete'].color }"><ElIcons.Delete /></el-icon>
                </div>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-dialog>

    <!-- 数据导入弹窗 -->
    <el-dialog v-model="importDialogVisible" title="数据导入" width="60%" class="import-dialog">
      <div class="import-dialog-content">
        <!-- 拖拽上传区域 -->
        <div class="drop-zone" :class="{ 'active': dragover }"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop">
          <div class="drop-zone-content">
            <i class="el-icon-upload"></i>
            <el-scrollbar v-if="uploadFiles.length > 0" class="file-list-scroll" max-height="200px">
              <div class="selected-files-header">
                <el-text type="info">已选择 {{ uploadFiles.length }} 个文件</el-text>
              </div>
              <div class="selected-files-list">
                <el-tag v-for="(file, index) in uploadFiles" :key="index" class="file-tag" closable @close="removeFile(index)">
                  {{ file.name }} ({{ Common.formatFileSize(file.size) }})
                </el-tag>
              </div>
            </el-scrollbar>
            <div class="drop-hint">拖拽文件或点击选择文件(可多选)，点击导入按钮完成</div>
            <el-button type="primary" @click="fileInputRef.click()">选择文件</el-button>
          </div>
        </div>
        
        <!-- 文件列表 -->
        <div v-if="uploadFiles.length > 0" class="upload-file-list">
          <div class="file-list-header">
            <div>文件列表</div>
            <div>{{ uploadFiles.length }}个文件</div>
          </div>
          <div class="file-items" style="display: flex; flex-wrap: wrap; gap: 10px;">
            <div v-for="(file, index) in uploadFiles" :key="index" class="file-item" style="width: calc((100% - 20px) / 3); box-sizing: border-box;">
              <div class="file-preview">
                <canvas class="preview-thumbnail" width="128" height="72" :style="{ backgroundImage: 'url(' + file.thumbnail + ')', backgroundSize: 'contain', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }"></canvas>
              </div>
              <div class="file-info">
                <div class="file-name">{{ file.name }}</div>
                <div class="file-size">{{ Common.formatFileSize(file.size) }}</div>
              </div>
              <el-button type="danger" size="small" circle @click="removeFile(index)">
                <i class="el-icon-delete">×</i>
              </el-button>
            </div>
          </div>
        </div>
      </div>

      <!-- 上传进度条：按实际发送的字节数计算 -->
      <div class="upload-progress-container">
        <div class="upload-progress-bar" :style="{ width: uploadProgress + '%' }"></div>
        <span class="upload-progress-text">{{ Math.floor(uploadProgress) }}%</span>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="importDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="uploadDataset" :disabled="isImportDisabled">导入</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 数据集详情弹窗 -->
    <div v-if="detailDialogVisible" class="detail-dialog">
      <div class="detail-dialog-header">
        <span>数据集详情</span>
        <button class="close-button" @click="detailDialogVisible = false">×</button>
      </div>
      
      <div class="detail-content">
        <div v-for="file in datasetFiles" :key="file.name" class="detail-file-item">
          <img :src="file.thumb" alt="缩略图">
          <div class="file-name">{{ file.name }}</div>
        </div>
      </div>
    </div>

    <!-- 标注任务弹窗 -->
    <el-dialog v-model="taskDetailDialogVisible" :width="'50%'" class="task-dialog" title="标注任务">
      <div class="task-dialog-content">
        <div class="left-panel">
          <div class="data-package-info">
            <div class="info-item">
              <span class="label">数据包名称：</span>
              <span class="value">{{ taskData.name }}</span>
            </div>
            <div class="info-item">
              <span class="label">简述：</span>
              <span class="value">{{ taskData.description }}</span>
            </div>
            <div class="info-item">
              <span class="label">总量：</span>
              <span class="value">{{ taskData.total }}</span>
            </div>
            <div class="info-item">
              <span class="label">派发数量：</span>
              <el-input v-model="taskData.distributed" size="small" style="width: 80px" />
            </div>
          </div>
          
          <div class="action-buttons">
            <el-button type="primary" :disabled="taskData.status !== 0" @click="distributeTask">派发</el-button>
            <el-button type="primary" :disabled="taskData.status !== 1" @click="completeSubpackage">完成封包</el-button>
          </div>
        </div>
        
        <div class="right-panel">
          <el-button type="primary" @click="labelTaskImportProcess(taskData.id)">进程导入</el-button>
          <div class="process-list" style="max-height: 400px; overflow-y: auto;">
            <div v-for="(process, index) in processes" :key="index" class="process-item">
              <div class="process-name">{{ process.name }}</div>
              <div class="process-status">
                <div class="annotation-progress-bar" style="display: flex; flex-direction: row">
                  <div class="approve-progress" :style="{ width: process.approved / process.total * 100 + '%', 'background-color': '#67C23A' }" :title="'已确认：' + process.approved"></div>
                  <div class="empty-progress" :style="{ width: process.empty / process.total * 100 + '%', 'background-color': '#FFD700' }" :title="'零值：' + process.empty"></div>
                  <div class="discard-progress" :style="{ width: process.discarded / process.total * 100 + '%', 'background-color': '#696969' }" :title="'丢弃：' + process.discarded"></div>
                  <div class="distributing-progress" :style="{ width: process.distributing / process.total * 100 + '%', 'background-color': '#409EFF' }" :title="'派发中：' + process.distributing"></div>
                  <div class="others-progress" :style="{ width: process.others / process.total * 100 + '%', 'background-color': '#FF6347' }" :title="'未审核：' + process.others"></div>
                </div>
                <el-button type="primary" class="review-button" @click="reqAuditContent(taskData, process)" :disabled="process.status !== Constant.TASK_STATUS.DOING">审核</el-button>
              </div>
            </div>
          </div>

          <el-dialog v-model="isAuditProcessVisible" class="tip-dialog" :show-close="false" :close-on-click-modal="false">
            <p>审核内容生成中</p>
            <el-progress :percentage="auditProcess"/>
          </el-dialog>
        </div>
      </div>
    </el-dialog>

    <!-- 标注任务弹窗 -->
    <el-dialog v-model="isTaskDeleteDialogVisible" :width="'30%'" class="task_delete-dialog">
      <template #header>
        <span style="text-align: left;">提示</span>
      </template>
      <p style="text-align: left;">当前删除任务：{{ deleteTaskId }}</p>
      <el-form>
        <el-form-item >
          <el-input v-model="taskDeleteInput" placeholder="手动输入'删除'后点击确定删除"></el-input>
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button type="primary" @click="handleConfirmDeleteTask">确定</el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 审核弹窗 -->
    <el-dialog v-model="reviewDialogVisible" class="review-dialog" :width="'50%'" title="标注任务">
      <div class="review-dialog-content">
        <!-- 图片显示区域 (红框1) -->
        <div class="image-display-area" @mousedown="startDrag" @mousemove="dragImage" @mouseup="stopDrag" @mouseleave="stopDrag" @wheel="handleWheel">
          <img :src="reviewData.images[reviewData.currentImageIndex].originalUrl" 
               alt="当前图片" 
               class="current-image"
               :style="{
                 transform: `scale(${scale}) translate(${position.x}px, ${position.y}px)`,
                 cursor: isDragging ? 'grabbing' : 'grab'
               }">
          <div class="zoom-controls">
            <button @click="resetZoom">重置</button>
          </div>
        </div>

        <!-- 操作按钮栏 (红框2) -->
        <div class="action-buttons-bar">
          <button class="action-button approve" @click="handleImageReview('APPROVE')">通过</button>
          <button class="action-button reject" @click="handleImageReview('REJECT')">打回</button>
          <button class="action-button empty" @click="handleImageReview('EMPTY')">置空</button>
          <button class="action-button discard" @click="handleImageReview('DISCARD')">抛弃</button>
        </div>
        
        <!-- 图片缩略图区域 (红框3) -->
        <div class="thumbnails-area">
          <div class="thumbnails-container">
            <div v-for="(image, index) in reviewData.images" :key="image.id" 
                 class="thumbnail" 
                 :class="{ 'active': index === reviewData.currentImageIndex, 'processed': image.status !== 'pending' }"
                 @click="selectImage(index)">
              <img :src="image.thumbUrl" alt="缩略图">
              <div class="thumbnail-status" :style="{ color: AUDIT_ST_SHOW_MAP[image.auditStatus]?.color }">{{ AUDIT_ST_SHOW_MAP[image.auditStatus]?.text }}</div> 
            </div>
          </div>
        </div>
        
        <!-- 底部按钮区 -->
        <div class="bottom-buttons">
          <button class="bottom-button" @click="handleReviewAction('temporaryLeave')">暂离</button>
          <button class="bottom-button" @click="handleReviewAction('redistribute')">重新派发</button>
          <button class="bottom-button" @click="handleReviewAction('complete')">结束并封包</button>
        </div>
      </div>
    </el-dialog>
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
  padding: 10px 20px;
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
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  height: auto;
  min-height: 95%;
}

.data-import-button {
  margin-bottom: 20px;
  cursor: pointer;
  width: 150px;
  height: 40px;
  margin-right: 20px;
}

.status-legend {
  display: flex;
  margin-bottom: 20px;
  gap: 25px;
  width: 380px;
  margin-left: 60%;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.legend-item img {
  width: 30px;
  height: 25px;
}

.dataset-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 20px;
  height: 80%;
}

.dataset-card {
  background-color: white;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  height: 285px;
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

.context-menu-item.danger {
  color: #f56c6c;
}

.context-menu-item.danger:hover {
  background-color: #fef0f0;
}

.progress.delete-progress {
  background: linear-gradient(45deg, #f56c6c, #d9534f);
}

.progress-text.deleting {
  color: #f56c6c;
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
  width: 80%;
  height: 80%;
  max-width: 80%;
  display: flex;
  flex-direction: column;
  max-height: 80%;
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
  height: 100px;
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

/* 内容区域样式 */
.content-area {
  flex: 1;
  padding: 20px;
  overflow-y: auto;
  position: relative;
  height: auto;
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

.task-list-header {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 10px;
}


/* 数据导入弹窗样式 */
.import-dialog .el-dialog__body {
  padding: 20px;
}

.import-dialog-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.drop-zone {
  border: 2px dashed #dcdfe6;
  border-radius: 8px;
  padding: 40px 0;
  text-align: center;
  background-color: #f5f7fa;
  transition: all 0.3s;
}

.drop-zone.active {
  border-color: #409eff;
  background-color: rgba(64, 158, 255, 0.1);
}

.drop-zone-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.drop-text {
  color: #606266;
  font-size: 14px;
  margin-bottom: 10px;
}

.drop-hint {
  color: #909399;
  font-size: 12px;
  margin-top: 10px;
}

.upload-file-list {
  border: 1px solid #ebeef5;
  border-radius: 4px;
}

.file-list-header {
  display: flex;
  justify-content: space-between;
  padding: 10px 15px;
  background-color: #f5f7fa;
  border-bottom: 1px solid #ebeef5;
  font-weight: bold;
}

.file-items {
  max-height: 300px;
  overflow-y: auto;
  padding: 10px;
}

.file-item {
  display: flex;
  align-items: center;
  padding: 10px;
  border-bottom: 1px solid #ebeef5;
}

.file-preview {
  width: 128px;
  height: 72px;
  margin-right: 15px;
  border-radius: 4px;
  overflow: hidden;
  background-color: #f5f7fa;
}

.file-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.video-preview {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #909399;
  color: white;
  font-size: 12px;
}

.file-info {
  flex: 1;
}

.file-name {
  font-size: 14px;
  color: #303133;
  margin-bottom: 5px;
  white-space: normal;
  word-wrap: break-word;
  max-width: 160px;
  text-align: center;
}

.file-size {
  font-size: 12px;
  color: #909399;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.task-dialog-content {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  margin-top: 2%;
}

.left-panel {
  width: 50%;
  
}

.right-panel {
  width: 50%;
}

.info-item {
  margin-bottom: 5%;
}

.data-package-info {
  text-align: left;
  margin-left : 10%;
}

.action-buttons {
  display: flex;
  justify-content: center;
  margin-top: 15%;
  margin-right: 10%;
}

.action-button {
  margin-right: 10%;
  background-color: #4a6baf;
  color: white;
}

.annotation-progress-bar {
  /* flex-direction: row; */
  flex: 1;
  height: 20px;
  margin-top: 10px;
  background-color: #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}

.annotation-progress {
  height: 100%;
  background-color: #4a6baf;
  transition: width 0.3s ease;
}

.process-status {
  display: flex;
  flex-direction: row;
}
.process-name {
  text-align: left;
}

.process-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* width: 90%; */
  margin-left: 10px;
}

.review-button {
  margin-left: 10px;
}

.import-process-button {
  background-color: #4a6baf;
  color: white;
  margin-left: 10px;
}

.failed-progress {
  height: 100%;
}

/* 审核弹窗样式 */
.review-dialog {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background-color: white;
  border-radius: 8px;
  box-shadow: 0 2px 20px rgba(0, 0, 0, 0.3);
  z-index: 1000;
  width: 80%;
  max-width: 1200px;
  height: 80vh;
  display: flex;
  flex-direction: column;
}

.review-dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background-color: #4a6baf;
  color: white;
  border-top-left-radius: 8px;
  border-top-right-radius: 8px;
}

.review-dialog-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 16px;
  overflow: hidden;
}

/* 图片显示区域 */
.image-display-area {
  position: relative;
  width: 540px;
  height: 360px;
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: #f0f0f0;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  margin: 0 auto 16px;
  overflow: hidden;
}

.current-image {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
  margin: 0 auto;
}

.zoom-controls {
  position: absolute;
  bottom: 10px;
  right: 10px;
  display: flex;
  gap: 5px;
}

.zoom-controls button {
  padding: 5px 10px;
  background-color: #4a6baf;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

/* 操作按钮栏 */
.action-buttons-bar {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-bottom: 16px;
  padding: 8px;
  background-color: #f5f5f5;
  border-radius: 4px;
}

.action-button {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  color: white;
  font-weight: bold;
  cursor: pointer;
  transition: background-color 0.2s;
}

.action-button.approve {
  background-color: #67C23A;
}

.action-button.reject {
  background-color: #F56C6C;
}

.action-button.empty {
  background-color: #909399;
}

.action-button.discard {
  background-color: #E6A23C;
}

/* 图片缩略图区域 */
.thumbnails-area {
  margin-bottom: 16px;
}

.thumbnails-container {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 8px 0;
}

.thumbnail {
  position: relative;
  width: 120px;
  height: 80px;
  border: 2px solid #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
  flex-shrink: 0;
  cursor: pointer;
}

.thumbnail.active {
  border-color: #e74413;
  border-width: 3px; /* 增加边框宽度 */
  box-shadow: 0 0 5px rgba(74, 107, 175, 0.5); /* 可选：添加阴影增强效果 */
}

.thumbnail.processed {
  opacity: 0.7;
}

.thumbnail img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumbnail-status {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  background-color: rgba(0, 0, 0, 0.5);
  color: white;
  font-size: 12px;
  padding: 2px 4px;
  text-align: center;
}

/* 底部按钮区 */
.bottom-buttons {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: auto;
  padding-top: 16px;
}

.bottom-button {
  padding: 8px 16px;
  background-color: #4a6baf;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.bottom-button:hover {
  background-color: #3a5b9f;
}

.upload-progress-container {
  position: relative;
  height: 30px;
  background-color: #f5f5f5;
  border-radius: 15px;
  overflow: hidden;
  margin: 20px 0;
}
.upload-progress-bar {
  height: 100%;
  width: 0%;
  background: linear-gradient(45deg, #4CAF50, #45a049);
  transition: width 0.3s ease;
}
.upload-progress-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #303133;
  font-size: 12px;
  pointer-events: none;
}
.operation-annotation-button,
.operation-delete-button,
.operation-copy-button {
  width: 70px;
  display: inline-block;
}

.avatar {
  display: flex;
  margin-right: 20px;
}
.avatar > div {
  flex: 1;
  text-align: center;
}

.avatar > div:not(:last-child) {
  border-right: 1px solid var(--el-border-color);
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