<script setup>
import { ref, reactive, onMounted , onBeforeUnmount} from 'vue'
import { useRouter } from 'vue-router'
import { computed } from 'vue'
import { wsManager } from '../../utils/websocket'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as Common from '../../utils/common.js'
import { ERR_CODE } from '../../utils/constants.js'

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

// 路由
const router = useRouter()
// 算法列表
const algorithmList = ref([])
let algorithmID = ref('')
const selectedWeight = ref('')
// 选中的算法
const selectedAlgorithm = ref('')

const showSchemeSelection = ref(false)

// 智能体相关数据
const weightCreator = ref('')
const timeSort = ref('latest')
const weightList = ref([])
let weightID = ref('')
// 智能体说明
const algorithmScene = ref('')
// 用户列表
const userList = ref([])

let localFileList = ref([])

// 上传文件相关数据
const uploadFiles = ref([])
const dragover = ref(false)
const showUploadFiles = ref(false)
const selectedFiles = ref([])
const uploadStatus = ref('')
let session_id = null;
let totalSize = 0;
let uploadedSize = 0;
// 打开文件选择器
const fileInputRef = ref(null)
const videoInputRef = ref(null)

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
  startTrain: 'normal',
  taskImport: 'normal',
  upload: '正常'
})

// 权重设置相关
const weightType = ref('')
const networkScaleOptions = ref([])
// 权重选项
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

// 添加处理函数
const handleWeightTypeChange = async (selectedValues) => {
  try {
    const requestData = genWeightListRequest()
    if (!requestData) {
      return
    }

    weightType.value = selectedValues[0] 
    if (selectedValues[0] === 'preset') {
      requestData.params.type = selectedValues[0]
      const response = await wsManager.sendMessage(requestData, '预设权重')
      if (response.status !== ERR_CODE.SUCCESS || response.isNull) {
        ElMessage.error('设置权重类别失败')
        return
      }
      updateWeightList(response)
    
    } else if (selectedValues[0] === 'user') {
      requestData.params.type = selectedValues[1]
      if (selectedValues[1] !== 'completed' && selectedValues[1] !== 'incompleted') {
        ElMessage.error('未找到对应的算法ID');
        return;
      }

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

// 处理拖拽事件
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
    // 遍历新文件并去重添加
    files.forEach(file => {
      if (!uploadFiles.value.some(f => f.name === file.name)) {
        addFilesToUpload([file]);
      }
    })
  }
}

// 移除上传文件
const removeFile = (index) => {
  // 释放URL对象
  URL.revokeObjectURL(uploadFiles.value[index].url)
  uploadFiles.value.splice(index, 1)
}

// 处理文件选择
const handleFileChange = (event) => {
  // uploadFiles = []
  const files = Array.from(event.target.files)
  console.log("files", files)
  // 移除已选择的视频文件
  if (uploadFiles.value) {
    uploadFiles.value = uploadFiles.value.filter(file => !file.type.startsWith('video/'));
  }
  
  if (files.length > 0) {
    // 遍历新文件并去重添加
    files.forEach(file => {
      if (!uploadFiles.value.some(f => f.name === file.name)) {
        addFilesToUpload([file]);
      }
    })
    event.target.value = '' // 重置文件输入
  }
}

const handleVideoChange = (event) => {
  const files = Array.from(event.target.files)
  if (files.length > 0) {
    // 清空现有上传文件
    uploadFiles.value.forEach(file => URL.revokeObjectURL(file.url))
    uploadFiles.value = []
    
    // 只添加第一个视频文件
    addFilesToUpload([files[0]])
    event.target.value = '' // 重置文件输入
  }
}

// 上传文件
const uploadDataset = async () => {
  const now = Date.now();
  // 2秒内重复点击则忽略
  if (now - lastClickTime.value < 1000) return;
  lastClickTime.value = now;
  // const files = document.getElementById('fileInput').files;
  // console.log(files)
  // console.log("=======")
  // console.log(uploadFiles.value)

  if (uploadFiles.value.length === 0) {
    ElMessage.warning('请先选择文件');
    return;
  }
  // console.log(uploadFiles.url)
  // console.log("---")
  // console.log("inference uploadFiles", uploadFiles)

  // 直接使用上传的文件对象
  const fileObjects = uploadFiles.value;

// console.log(fileObjects)

  try {
    // 计算总大小
    totalSize = uploadFiles.value.reduce((sum, fileInfo) => sum + (fileInfo.file?.size || fileInfo.size), 0);
    
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'select_localfile',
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
    console.log("requestData", requestData)
    // 发送rawdataimport请求获取端口和网关信息
    const response = await wsManager.sendMessage(requestData);
    
    console.log("response", response)
    
    if (response.status === 1) {
      const port = response.params.port; // 获取端口
      const gateway = response.params.gateway; // 获取网关
      const session_id = response.params.sessionID; // 获取session_id

      const messageHandler = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.operation === 'localfile_list') {
          localFileList.value = msg.params.fileList;
          console.log('Received file localFileList:', localFileList.value);
          // 这里可以添加处理fileList的逻辑

        }
      };
    
      wsManager.ws.addEventListener('message', messageHandler);
    
      // 保存handler引用以便后续移除
      window._currentMessageHandler = messageHandler;
    
    
      // 开始上传所有文件
      ElMessage.success('开始上传文件...');
      await Promise.all(fileObjects.map(file => 
        uploadFile(file, session_id, port, gateway)
      ));
      // await Promise.all(uploadFiles.value.map(fileInfo => 
      //   uploadFile(fileInfo.file || fileInfo, session_id, port, gateway)
      // ));
    
      ElMessage.success('所有文件上传完成');
    }


    
  } catch (error) {
    console.error('上传出错:', error);
    ElMessage.error('上传失败');
  }
}

const uploadFile = async (file, sessionId, port, gateway) => {
  
  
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
    // if (!file.arrayBuffer) {
    //   throw new Error('无效的文件对象111');
    // }
    // console(111111)
    // 统一处理两种文件对象结构
    const fileObj = file.file || file;
    // console.log("inference fileObj", fileObj)
    // console.log(file)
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
      const chunk = fileObj .slice(offset, offset + CHUNK_SIZE);
      dataWs.send(await chunk.arrayBuffer());
      fileUploaded += chunk.size;
      uploadedSize += chunk.size;
      
      // 更新进度
      const progress = (uploadedSize / totalSize * 100).toFixed(1);
      document.querySelector('.upload-progress-bar').style.width = `${progress}%`;
      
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

// 处理时间排序变化
const handleTimeSortChange = async () => {
  if (selectedAlgorithm.value) {
    const algorithmId = algorithmList.value.find(item => item.name === selectedAlgorithm.value)?.id
    if (algorithmId) {
      try {
        if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
          await wsManager.connect()
        }
        
        const requestData = {
          requestID: Date.now().toString(),
          operation: 'get_algo_weightlist',
          params: {
            algorithmID: algorithmId,
            timeSort: timeSort.value === 'latest' ? 'latest' : 'oldest',
            accountID: weightCreator.value ? userList.value.find(u => u.name === weightCreator.value)?.uid || '' : ''
          },
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || ''
        }
        console.log("requestData", requestData)
        const response = await wsManager.sendMessage(requestData)
        console.log("response", response)
        if (response.status === 1 && !response.isNull) {
          weightList.value = response.params.weightList.map(item => ({
            id: item.id,
            name: item.name,
            date: item.date,
            score: item.score,
            creator: item.creator || item.name.split('_')[0],
            isPrivate: item.isPrivate || false
          }))
        }
      } catch (error) {
        console.error('获取智能体列表失败:', error)
        ElMessage.error('获取智能体列表失败')
      }
    }
  }
}

// 获取算法列表
const getAlgorithmList = async () => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
     
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'get_algorithmlist',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    
    const response = await wsManager.sendMessage(requestData, '获取算法列表')
    if (response.status === ERR_CODE.SUCCESS) {
      algorithmList.value = response.params.algorithmList
    }

    ElMessage.success('接收算法列表成功')
  } catch (error) {
    ElMessage.error('获取算法列表失败')
    console.error('获取算法列表失败:', error)
  }
  // algorithmList.value = [
  //   { id: 1, name: '算法A', scene: '场景A' },
  //   { id: 2, name: '算法B', scene: '场景B' },
  //   { id: 3, name: '算法C', scene: '场景C' },
  // ]
}

// 处理算法选择
const handleAlgorithmChange = async () => {
  if (selectedAlgorithm.value) {
    
    const algorithm = algorithmList.value.find(item => item.name === selectedAlgorithm.value)
    const algorithmId = algorithm?.id
    algorithmID.value = algorithmId
    if (algorithmId) {
      algorithmScene.value = algorithm.describe || ''
      showSchemeSelection.value = true
      try {
        if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
          await wsManager.connect()
        }
        
        // 获取用户列表
        const userRequestData = {
          requestID: Date.now().toString(),
          operation: 'get_weight_user_list',
          params: {
            algorithmID: algorithmId
          },
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || ''
        }
        
        // 获取智能体列表
        const weightRequestData = {
          requestID: Date.now().toString(),
          operation: 'get_algo_weightlist',
          params: {
            algorithmID: algorithmId,
            timeSort: timeSort.value === '时间正序' ? 'oldest' : 'latest',
            accountID: ""
          },
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || ''
        }
        
        const userResponse = await wsManager.sendMessage(userRequestData, '获取用户列表')
        const weightResponse = await wsManager.sendMessage(weightRequestData, '预设权重')
        
        if (userResponse.status === 1 && !userResponse.isNull) {
          weightCreator.value = ''
          // 使用响应式数据更新用户列表
          userList.value = userResponse.params.userList
        }
        
        if (weightResponse.status === 1 && !weightResponse.isNull) {
          weightList.value = weightResponse.params.weightList.map(item => ({
            id: item.id,
            name: item.name,
            date: item.date,
            score: item.score,
            creator: item.creator || item.name.split('_')[0],
            isPrivate: item.isPrivate || false
          }))
        }
        
      } catch (error) {
        console.error('获取数据失败:', error)
        ElMessage.error('获取数据失败')
      }
    }
  }
}

// 处理智能体创建用户选择变化
const handleWeightCreatorChange = async () => {
  if (selectedAlgorithm.value) {
    const algorithmId = algorithmList.value.find(item => item.name === selectedAlgorithm.value)?.id
    if (algorithmId) {
      try {
        if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
          await wsManager.connect()
        }
        
        const requestData = {
          requestID: Date.now().toString(),
          operation: 'get_algo_weightlist',
          params: {
            algorithmID: algorithmId,
            timeSort: timeSort.value === '时间正序' ? 'oldest' : 'latest',
            accountID: weightCreator.value ? userList.value.find(u => u.name === weightCreator.value)?.uid || '' : ''
          },
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || ''
        }
        console.log("requestData", requestData)
        const response = await wsManager.sendMessage(requestData)
        console.log("response", response)
        if (response.status === 1 && !response.isNull) {
          weightList.value = response.params.weightList.map(item => ({
            id: item.id,
            name: item.name,
            date: item.date,
            score: item.score,
            creator: item.creator || item.name.split('_')[0],
            isPrivate: item.isPrivate || false
          }))
        }
        console.log("weightList", weightList.value)
      } catch (error) {
        console.error('获取智能体列表失败:', error)
        ElMessage.error('获取智能体列表失败')
      }
    }
  }
}

const handleWeightVisibilityChange = async (weight) => {
  try {
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'switch_weight_visible',
      params: {
        weightID: weight.id
      },
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    console.log("requestData", requestData)
    const response = await wsManager.sendMessage(requestData);
    
    console.log("response", response)
    // console.log("weight.isPrivate before change", weight.isPrivate)
    if (response.status === 1) {
      ElMessage.success('智能体可见性切换成功');
      // weight.isPrivate = !weight.isPrivate;
    } else {
      ElMessage.error('智能体可见性切换失败');
      // 恢复原状态
      weight.isPrivate = !weight.isPrivate;
    }
    // console.log("weight.isPrivate after change", weight.isPrivate)
  } catch (error) {
    ElMessage.error('请求失败：' + error.message);
    // 恢复原状态
    weight.isPrivate = !weight.isPrivate;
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

// 添加文件到上传列表
const addFilesToUpload = (files) => {
  for (const file of files) {
    // 检查是否为图片或视频
    if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
      // 创建预览URL
      const url = URL.createObjectURL(file)
      uploadFiles.value.push({
        file,
        name: file.name,
        size: file.size,
        type: file.type,
        url
      })
    }
  }
}

// 推理演示相关数据
const currentStep = ref(1)
const selectedSource = ref('dataRepository')
const mediaType = ref('image')
const showInferenceDemo = ref(true)
const selectedDatasetId = ref(null)
const selectedWeightId = ref(null)
const selectAll = ref(false)

// 全选/取消全选
const handleSelectAllChange = (val) => {
  mediaFiles.value.forEach(file => {
    file.selected = val
  })
}

// 切换单个文件选择状态
const toggleFileSelection = (file) => {
  if (mediaType.value === 'video') {
    // 视频类型只允许单选，先取消所有选中
    mediaFiles.value.forEach(f => f.selected = false);
    file.selected = true; // 选中当前文件
  } else {
    // 非视频类型保持原有多选逻辑
    file.selected = !file.selected;
  }
  // 更新全选状态（视频类型时全选始终为false）
  selectAll.value = mediaFiles.value.every(f => f.selected)
}

// 筛选类型数据
const filterTypeList = ref([
  { id: 1, name: '筛选类型1' },
  { id: 2, name: '筛选类型2' },
  { id: 3, name: '筛选类型3' },
  { id: 4, name: '筛选类型4' }
])
const selectedFilterTypes = ref([])



// 推理结果数据
const isInferencing = ref(false)
const inferenceProgress = ref(25)
const inferenceResults = ref([])

// 筛选后的智能体列表
const filteredWeightList = computed(() => {
  let result = [...weightList.value]
  
  // 按创建者筛选
  if (weightCreator.value) {
    result = result.filter(item => item.creator === weightCreator.value)
  }
  
  // 按时间排序
  if (timeSort.value === '时间正序') {
    result.sort((a, b) => new Date(a.date) - new Date(b.date))
  } else {
    result.sort((a, b) => new Date(b.date) - new Date(a.date))
  }
  
  return result
})

// 数据集数据
const datasets = ref([])

// 获取数据集列表
const getDatasetList = async () => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'get_rawdatafolder_list',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }

    const response = await wsManager.sendMessage(requestData, "获取数据集列表")
    if (response.status === 1) {
      datasets.value = response.params.folderList.map((folder, index) => ({
        datasetId: index + 1,
        name: folder,
        // status: 'unprocessed',
        progress: 0
      }))
    } else {
      console.error('获取数据集列表失败:', response.message)
      ElMessage.error('获取数据集列表失败')
    }
  } catch (error) {
    console.error('获取数据集列表失败:', error)
    ElMessage.error('获取数据集列表失败')
  }
}

// 模拟媒体文件数据
const mediaFiles = ref([])

// 获取状态图标
const getStatusIcon = (status) => {
  switch (status) {
    case 'unprocessed':
      return '/pic/dataManagement/未处理.png'
    case 'formatted':
      return '/pic/dataManagement/已格式化.png'
    case 'filtered':
      return '/pic/dataManagement/已完成筛选.png'
    default:
      return '/pic/dataManagement/未处理.png'
  }
}

// 选择数据集
const selectDataset = (dataset) => {
  selectedDatasetId.value = dataset.datasetId
  // 模拟加载媒体文件
  loadMediaFiles(dataset.datasetId)
}

// 加载媒体文件
const loadMediaFiles = async (datasetId) => {
  try {
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'get_thumbnail',
      uid: localStorage.getItem('uid') || '',
      params: { 
        folderName: datasets.value.find(d => d.datasetId === datasetId)?.name || '',
        type: mediaType.value
      },
      authToken: localStorage.getItem('authToken') || ''
    }

    const response = await wsManager.sendMessage(requestData, '获取缩略图');
    const gateway = response.params?.gateway; // 获取响应中的gateway字段
    if (response.status === 1) {
      const serverIp = await fetch('/config.xml').then(res => res.text()).then(str => (new DOMParser()).parseFromString(str, 'text/xml').querySelector('ip').textContent);
      const baseUrl = `http://${serverIp}:${response.params.port}${response.params.gateway}`;
      mediaFiles.value = response.params.filelist.map(file => ({
        id: file.name,
        name: file.name,
        thumbnail: `${baseUrl}/${file.thumb}`,
        original_abs: file.original_abs,
        selected: false
      }));
    } else {
      console.error('获取缩略图失败:', response.message);
      ElMessage.error('获取缩略图失败');
    }
  } catch (error) {
    console.error('获取缩略图出错:', error);
    ElMessage.error('获取缩略图出错');
  }
}

// // 切换文件选中状态
// const toggleFileSelection = (file) => {
//   file.selected = !file.selected
// }
// 下一步
// 防抖：记录上次点击时间戳
const lastClickTime = ref(0);

const goToNextStep = () => {
  const now = Date.now();
  // 2秒内重复点击则忽略
  if (now - lastClickTime.value < 1000) return;
  lastClickTime.value = now;
  if (selectedSource.value === 'localFile') {
    // console.log("localFileList", localFileList)
    // console.log("localFileList.value", localFileList.value)
    // console.log("localFileList.value.length", localFileList.value.length)
    if (!localFileList.value || (Array.isArray(localFileList.value) && localFileList.value.length === 0)) {
      ElMessage.warning('请先选择文件并上传');
      return; 
    } 

    // console.log("localFile localFileList.value", localFileList)
    
  } else if (selectedSource.value === 'dataRepository') {
    const selectedFiles = mediaFiles.value.filter(file => file.selected);
    if (mediaType.value === 'video' && selectedFiles.length !== 1) {
      ElMessage.warning('请选择1个视频文件');
      return;
    } else if (mediaType.value === 'image' && selectedFiles.length === 0) {
      ElMessage.warning('请至少选择1张图片');
      return;
    }
    localFileList.value = selectedFiles.map(file => file.original_abs);
    // console.log("localFileList.value", localFileList.value)
  }
  // console.log("localFileList.value", localFileList.value)
  if (currentStep.value < 2) {
    currentStep.value++
    getAlgorithmList()
  }
  showInferenceDemo.value = false
  // showSelectWeight.value = true
}
// 返回主页
const goToHome = () => {
  router.push('/')
}
// 上一步
const goToFrontStep = () => {
  if (currentStep.value > 1) {
    currentStep.value--
  }
  showInferenceDemo.value = true
  // showSelectWeight.value = true
}

// 开始推理
const startInference = async () => {
  console.log(algorithmID.value, weightID.value)
  if (!algorithmID.value || !weightID.value) {
    ElMessage.error('请选择算法和智能体')
    return
  }
  console.log("mediaType.value", mediaType.value)
  console.log("selectedSource.value", selectedSource.value)
  // let sourceDataList = []
  // if (selectedSource.value === 'localFile') {
  //   sourceDataList = localFileList
  // } else if (selectedSource.value === 'dataRepository') {
    
  // }
  let realMediaType = mediaType.value
  if (selectedSource.value === 'realTimeInference') {
    realMediaType = 'stream'
  } else if (selectedSource.value ==='localFile') {
    const firstFile = uploadFiles.value[0];
    if (firstFile?.type.startsWith('video/')) {
      realMediaType = 'video';
    } else if (firstFile?.type.startsWith('image/')) {
      realMediaType = 'image';
    }
  } else if (selectedSource.value ==='dataRepository') {
    realMediaType = mediaType.value
  }
  const requestData = {
    operation: 'start_inference',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: {
      algorithmID: algorithmID.value,
      weightID: weightID.value,
      type: realMediaType,
      from: selectedSource.value,
      packName: '',
      sourceData: localFileList.value,
      weightType: weightType.value,
    }
  }

  console.log("inference requestData", requestData)
  try {
    const response = await wsManager.sendMessage(requestData)
    // const response = 
    // {
    //   "status": 1,
    // }
    console.log("response", response)
    const liveVideoGateway = response.params?.gateway; // 获取响应中的gateway字段
    sessionStorage.setItem('liveVideoGateway', liveVideoGateway);
    sessionStorage.setItem('weightID', selectedWeight.value);
    if (response.status === 1) {
      // 信号源为本地文件
      if (selectedSource.value === 'localFile' && localFileList.value.length > 0) {
        if (realMediaType === 'image') {
          router.push('/start-pictures-inference')
        } else {
          router.push('/start-inference')
        }
        //信号源为数据仓库
      } else if (selectedSource.value === 'dataRepository') {
        if (realMediaType === 'image') {
          router.push('/start-pictures-inference')
        } else {
          router.push('/start-inference')
        }
        //信号源为实时推理
      } else if (selectedSource.value === 'realTimeInference') {
        // 待开发
        router.push('/start-live-video-inference')
      }

      // // 监听推理心跳
      // wsManager.on('inferenceheartbeat', (data) => {
      //   if (mediaType.value === 'image') {
      //     router.push('/start-pictures-inference')
      //   } else {
      //     router.push('/start-inference')
      //   }
      // })
    } else {
      ElMessage.error('启动推理失败: ' + (response.message || '未知错误'))
    }
  } catch (error) {
    console.error('启动推理出错:', error)
    ElMessage.error('启动推理失败')
  }
}

const getInferenceState = async () => {
  const requestData = {
    operation: 'get_inference_state',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
  }

  const response = await wsManager.sendMessage(requestData, '获取推理状态')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('获取推理状态失败') 
    return
  }

  if (response.params.state === 0) {
    getAlgorithmList() // 获取算法列表
  } 
  else if (response.params.state === 1 || response.params.state === 2) {
    let tipContent = (response.params.state === 1 ? '推理正在进行中': '推理已完成') + '，点击确定跳转到训练页面'
    ElMessageBox.alert(
      tipContent,
      '',
      {
        confirmButtonText: '确定',
        showClose: false
      }
    ).then(() => {
      if (response.params.dataType === 'image') {
        router.push('/start-pictures-inference')
      } else {
        router.push('/start-inference')
      } 
    })
  } else if (response.params.state === 3) {
    ElMessageBox.alert(
      `推理过程出现错误，确定返回创建页面`,
      '',
      {
        confirmButtonText: '确定',
        showClose: false
      }
    ).then(() => {
      router.push('/model-training')
    })
  } else {
    ElMessage.error('系统繁忙')
    router.push('/')
  }
}


// 页面加载时获取算法列表
onMounted(() => {
  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000)

  // 获取训练状态
  getInferenceState()
})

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
    wsConnected.value = false
  }
}

// 组件挂载时初始化WebSocket
onMounted(() => {
  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000)

  initWebSocket().then(() => {
    getDatasetList()
  })
})

// 组件卸载时关闭WebSocket
onBeforeUnmount(() => {
  if (wsManager.ws && window._currentMessageHandler) {
    wsManager.ws.removeEventListener('message', window._currentMessageHandler)
    delete window._currentMessageHandler
  }
})
</script>

<template>
  <div class="model-training-container">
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
        <!-- 推理演示主体区域 -->
        <div class="inference-main">
          <div class="title-area">
            <div class="title">
              <img src="/pic/trainingManagement/icon.png" alt="推理演示">
              <span>推理任务创建</span>
            </div>
          
          <!-- 任务导入按钮
          <div class="task-import-button"
               @mouseenter="handleMouseEnter('taskImport')"
               @mouseleave="handleMouseLeave('taskImport')"
               @mousedown="handleMouseDown('taskImport')"
               @mouseup="handleMouseUp('taskImport')">
            <img :src="
              buttonStates.taskImport === 'normal' ? '/pic/trainingManagement/任务导入-正常.png' : 
              buttonStates.taskImport === 'hover' ? '/pic/trainingManagement/任务导入-悬浮.png' : 
              '/pic/trainingManagement/任务导入-点击.png'" alt="任务导入">
          </div> -->
          </div>
          <!-- 虚线分隔线 -->
          <div class="divider-line">
            <img src="/pic/trainingManagement/虚线横向.png" alt="分隔线">
          </div>
          <!-- 新增的flex容器 -->
          <div class="steps-container"> 
            <!-- 步骤区域 -->
            <div class="steps-area">
              <div class="step">
                <div class="step-icon">
                  <img src="/pic/trainingManagement/1-正常.png" alt="步骤1">
                </div>
                
                <div class="step-arrow" v-if="currentStep === 1">
                  <img src="/pic/trainingManagement/步骤-箭头.png" alt="箭头">
                </div>
                <span>信号源选择</span>
                <div class="step-check" v-if="currentStep === 2">
                  <img src="/pic/trainingManagement/步骤-对号.png" alt="对号">
                </div>
              </div>
              <div class="step-divider">
                <img src="/pic/trainingManagement/虚线.png" alt="分隔线" style="margin-left: -30px">
              </div>
              <div class="step">
                <div class="step-icon">
                  <img :src="currentStep === 1 ? '/pic/trainingManagement/2-未激活.png' : '/pic/trainingManagement/2-正常.png'" alt="步骤2">
                </div>
                
                <div class="step-arrow" v-if="currentStep === 2">
                  <img src="/pic/trainingManagement/步骤-箭头.png" alt="箭头">
                </div>
                <span>智能体选择</span>
              </div>
            </div>

            <!-- 信号源选择区域 -->
            <div class="signal-source-selection" v-if="showInferenceDemo">
              <div class="source-type">
                <span>信号源：</span>
                <select v-model="selectedSource">
                  <option value="dataRepository">数据仓库</option>
                  <option value="localFile">本地文件</option>
                  <option value="realTimeInference">实时推演</option>
                </select>
              </div>
              
              <!-- 数据仓库选择区域 -->
              <div class="data-repository-area" v-if="selectedSource === 'dataRepository'">
                <!-- 媒体类型选择 -->
                <div class="media-type-selection">
                  <div class="radio-group">
                    <label class="radio-item">
                      <input type="radio" v-model="mediaType" value="image" @change="selectedDatasetId && loadMediaFiles(selectedDatasetId)">
                      <span>图像</span>
                    </label>
                    <label class="radio-item">
                      <input type="radio" v-model="mediaType" value="video" @change="selectedDatasetId && loadMediaFiles(selectedDatasetId)">
                      <span>视频</span>
                    </label>
                  </div>
                  
                  <!-- 状态图标说明 -->
                  <div class="status-legend">
                    <div class="legend-item">
                      <img src="/pic/dataManagement/未处理.png" alt="未处理">
                      <span>未处理</span>
                    </div>
                    <div class="legend-item">
                      <img src="/pic/dataManagement/已格式化.png" alt="已格式化">
                      <span>已格式化</span>
                    </div>
                    <div class="legend-item">
                      <img src="/pic/dataManagement/已完成筛选.png" alt="已完成筛选">
                      <span>已完成筛选</span>
                    </div>
                  </div>
                </div>
                
                <!-- 数据集和媒体文件展示区域 -->
                <div class="dataset-media-container">
                  <!-- 数据集列表 -->
                  <div class="dataset-list-container">
                    <div class="dataset-list">
                      <div v-for="dataset in datasets" :key="dataset.datasetId" class="dataset-card"
                           @click="selectDataset(dataset)" 
                           :class="{selected: selectedDatasetId === dataset.datasetId}">
                        <div class="dataset-image">
                          <img src="/pic/dataManagement/数据集.png" alt="数据集">
                          <img :src="getStatusIcon(dataset.status)" alt="状态" class="status-icon">
                        </div>
                        <div class="dataset-info">
                          <div class="dataset-name">{{ dataset.name }}</div>
                          <!-- <div class="progress-bar">
                            <div class="progress" :style="{ width: dataset.progress + '%' }"></div>
                          </div> -->
                          <!-- <div class="progress-text">{{ dataset.progress }}%</div> -->
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 全选按钮 -->
                  <div class="select-all-container">
                    <el-checkbox v-model="selectAll" @change="handleSelectAllChange" :disabled="mediaType === 'video'">全选</el-checkbox>
                  </div>
                  
                  <!-- 媒体文件展示 -->
                  <div class="media-files-container">
                    <div class="media-files">
                      <div v-for="file in mediaFiles" :key="file.id" class="media-file"
                         @click="toggleFileSelection(file)"
                         :class="{selected: file.selected}">
                        <img :src="file.thumbnail" alt="媒体文件">
                        <div class="media-file-name">{{ file.name }}</div>
                      </div>
                    </div>
                  </div>
                </div>
                
                
              </div>
              <!-- 本地文件选择区域 -->
              <div class="local-file-area" v-if="selectedSource === 'localFile'">
                <!-- 本地文件选择 -->
                <div class="import-dialog-content">
                  <!-- 拖拽上传区域 -->
                  <div 
                    class="drop-zone" 
                    :class="{ 'active': dragover }"
                    @dragover="handleDragOver"
                    @dragleave="handleDragLeave"
                    @drop="handleDrop"
                  >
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
                      <div class="drop-text">拖拽文件到此处，或手动上传文件</div>
                      <input type="file" ref="fileInputRef" style="display: none" @change="handleFileChange" multiple accept="image/*">
                      <el-button type="primary" @click="fileInputRef.click()">选择图片</el-button>
                      
                      <!-- <div style="border-top: 1px dashed #ddd; margin: 10px 10px;"></div> -->
                      <div class="drop-text">或</div>
                      <input ref="videoInputRef" type="file" accept="video/*" hidden @change="handleVideoChange" />
                      <el-button type="primary" @click="videoInputRef.click()" style="margin-top: 0px;">选择视频</el-button>
                      <div class="drop-hint">支持上传多张图片或单个视频</div>
                    </div>
                  </div>
        
                  <!-- 文件列表 -->
                  <div v-if="uploadFiles.length > 0" class="upload-file-list">
                    <div class="file-list-header">
                      <div>文件列表</div>
                      <div>{{ uploadFiles.length }}个文件</div>
                    </div>
                    <div class="file-items" style="display: flex; flex-wrap: wrap; gap: 10px;">
                      <div v-for="(file, index) in uploadFiles" :key="index" class="file-item" style="width: calc(30% - 10px); margin: 5px;">
                        <div class="file-preview">
                          <img v-if="file.type.startsWith('image/')" :src="selectedFiles.length > 0 ? selectedFiles[0].url : file.url" alt="预览" />
                          <div v-else-if="file.type.startsWith('video/')" class="video-preview">视频文件</div>
                        </div>
                        <div class="file-info">
                          <div class="file-name">{{ file.name }}</div>
                          <div class="file-size">{{ (file.size / 1024).toFixed(2) }} KB</div>
                        </div>
                        <el-button type="danger" size="small" circle @click="removeFile(index)">
                          <i class="el-icon-delete">×</i>
                        </el-button>
                      </div>
                    </div>
                  </div>
                </div>
                <div id="upload-status">选择文件后点击上传按钮</div>
                <!-- 在此处添加导入进度条 -->
                <div class="upload-progress-container">
                  <div class="upload-progress-bar"></div>
                </div>
              </div>
              <!-- 实时推演选择区域 -->
              <div class="real-time-inference-area" v-if="selectedSource === 'realTimeInference'">
                <!-- 实时推演相关内容 -->
                <div class="real-time-content">
                  <p>实时推演功能正在开发中...</p>
                </div>
              </div>
            </div>
            
            <div class="algorithm-setup" v-if="currentStep === 2"> <!-- 算法设置步骤 -->
              <div class="algorithm-selection-area"> <!-- 算法选择区域 -->
                <div class="algorithm-name"> <!-- 智能体模板 -->
                  <span>智能体模板：</span>
                  <select v-model="selectedAlgorithm" @change="handleAlgorithmChange">
                    <option value="" disabled>选择算法</option>
                    <option v-for="algo in algorithmList" :key="algo.id" :value="algo.name">{{ algo.name }}</option>
                  </select>
                </div>
                <div class="algorithm-scene"> <!-- 智能体说明 -->
                  <span>智能体说明：</span>
                  <input type="text" v-model="algorithmScene" placeholder="请输入智能体说明" readonly>
                </div>
              </div>
              
              <!-- 智能体选择 -->
              <div class="weight-selection">
                <!-- 智能体筛选区域 -->
                <div class="weight-filter-area">
                  <!-- 权重设置 -->
                  <div class="weight-type filter-row">
                    <span>权重类型：</span>
                    <el-cascader 
                      v-model="weightType"
                      :options="weightOptions"
                      @change="handleWeightTypeChange"
                      clearable
                    ></el-cascader>
                  </div>
                  
                  <!-- 智能体创建用户 -->
                  <div class="weight-creator filter-row">
                    <span>智能体创建用户：</span>
                    <select v-model="weightCreator" @change="handleWeightCreatorChange">
                      <option value="">全部用户</option>
                      <option v-for="user in userList" :value="user.name" :key="user.uid">{{ user.name }}</option>
                    </select>
                  </div>
                  
                  <!-- 时间排序 -->
                  <div class="time-sort filter-row">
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
                    <div class="weight-info">
                      <div>智能体创建用户：{{ weight.creator }}</div>
                      <div>创建创建日期：{{ weight.date }}</div>
                      <div>得分：{{ weight.score }}</div>
                    </div>
                  </div>
                </div>  
              </div>
            </div>
          </div>
            
          <!-- 按钮区域 -->
          <div class="button-area" v-if="showInferenceDemo">
            <button class="upload-button" v-if="selectedSource === 'localFile'"
                    @mouseenter="handleMouseEnter('upload')"
                    @mouseleave="handleMouseLeave('upload')"
                    @mousedown="handleMouseDown('upload')"
                    @mouseup="handleMouseUp('upload')"
                    @click="uploadDataset">
              上传
            </button>
            <!-- 在此处添加上传按钮，按钮样式与‘下一步’按钮保持一致” -->
            <button class="next-step-button"
                    @mouseenter="handleMouseEnter('nextStep')"
                    @mouseleave="handleMouseLeave('nextStep')"
                    @mousedown="handleMouseDown('nextStep')"
                    @mouseup="handleMouseUp('nextStep')"
                    @click="goToNextStep"
                    >
              下一步
            </button>
            
          </div>
          <div class="button-area-inference" v-if="!showInferenceDemo">
            <button class="front-step-button"
                    @mouseenter="handleMouseEnter('frontStep')"
                    @mouseleave="handleMouseLeave('frontStep')"
                    @mousedown="handleMouseDown('frontStep')"
                    @mouseup="handleMouseUp('frontStep')"
                    @click="goToFrontStep">
              上一步
            </button>
            <button class="start-inference-button"
                    @mouseenter="handleMouseEnter('startInference')"
                    @mouseleave="handleMouseLeave('startInference')"
                    @mousedown="handleMouseDown('startInference')"
                    @mouseup="handleMouseUp('startInference')"
                    @click="startInference">
              开始推理
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dataset-media-container {
  display: flex;
  flex-direction: row;
  gap: 20px;
  width: 85%;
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
  color: #333;
}

.section-title {
  font-weight: bold;
  margin-bottom: 10px;
}

.task-import-button {
  cursor: pointer;
}

.task-import-button img {
  height: 40px;
}

/* 推理演示主体区域 */
.inference-main {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.steps-container {
  display: flex;
  gap: 20px;
  margin-bottom: 20px;
  background-color: white;
}

.signal-source-selection {
  flex: 5;
}

.step {
  display: flex;
  align-items: center;
  margin-right: 40px;
  position: relative;
}

.step-icon img {
  width: 100px;
  height: 100px;
  margin-right: 10px;
}

.step span{
  font-size: 25px;
  font-weight: bold;
  margin-left: 20px;
}

.step-arrow {
  position: absolute;
  left: 95px;
  top: 50%;
  transform: translateY(-50%);
}

.step-arrow img {
  width: 20px;
  height: 20px;
}

.step-check {
  position: absolute;
  right: 78%;
  top: 50%;
  transform: translateY(-50%);
}

.step-check img {
  width: 20px;
  height: 20px;
}

/* 信号源选择区域 */
.signal-source-selection {
  margin-bottom: 30px;
}

.source-type {
  display: flex;
  align-items: center;
  margin-bottom: 20px;
}

.source-type span {
  margin-right: 10px;
  font-weight: bold;
}

.source-type select {
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
  width: 200px;
}

/* 媒体类型选择 */
.media-type-selection {
  margin-bottom: 20px;
}

.radio-group {
  display: flex;
  margin-bottom: 15px;
}

.radio-item {
  display: flex;
  align-items: center;
  margin-right: 20px;
  cursor: pointer;
}

.radio-item input {
  margin-right: 5px;
}

/* 状态图标说明 */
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

/* 数据集和媒体文件展示区域 */
.dataset-media-area {
  display: flex;
  gap: 20px;
  margin-bottom: 20px;
  width: 45%;
}

.dataset-list-container {
  flex: 1;
  border: 1px solid #ddd;
  border-radius: 5px;
  padding: 15px;
  max-height: 400px;
  overflow-y: auto;
}

.dataset-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 15px;
}

.dataset-card {
  background-color: white;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: all 0.3s;
}

.dataset-card.selected {
  border: 2px solid #4a6baf;
}

.dataset-image {
  position: relative;
  height: 100px;
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: #f5f5f5;
}

.dataset-image img {
  width: 60px;
  height: 60px;
}

.status-icon {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 20px !important;
  height: 20px !important;
}

.dataset-info {
  padding: 10px;
}

.dataset-name {
  /* font-weight: bold; */
  margin-bottom: 5px;
  font-size: small;
}

.progress-bar {
  height: 5px;
  background-color: #eee;
  border-radius: 3px;
  margin-bottom: 5px;
  overflow: hidden;
}

.progress {
  height: 100%;
  background-color: #4a6baf;
}

.progress-text {
  font-size: 12px;
  color: #666;
  text-align: right;
}

/* 媒体文件展示 */
.media-files-container {
  flex: 1;
  border: 1px solid #ddd;
  border-radius: 5px;
  padding: 15px;
  max-height: 400px;
  overflow-y: auto;
  width: 42%;
}

.media-files {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 15px;
}

.media-file {
  background-color: white;
  border-radius: 5px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: all 0.3s;
  height: 145px;
}

.media-file.selected {
  border: 2px solid #4a6baf;
  background-color: white;
  border-radius: 5px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: all 0.3s;
  height: 145px;
}

.media-file img {
  width: 100%;
  height: 100px;
  object-fit: cover;
}

.media-file-name {
  padding: 8px;
  font-size: 12px;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 实时推演区域 */
.real-time-inference-area {
  border: 1px solid #ddd;
  border-radius: 5px;
  padding: 20px;
  min-height: 300px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.real-time-content {
  text-align: center;
  color: #666;
}

/* 按钮区域 */
.button-area {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

/* 按钮区域 */
.button-area-inference {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
  margin-right: 20px;
}
.upload-button,
.next-step-button {
  margin-left: 20px;
  background-color: #4a6baf;
  color: white;
  border: none;
  border-radius: 4px;
  padding: 10px 20px;
  cursor: pointer;
  font-size: 16px;
  transition: background-color 0.3s;
}
.upload-button:hover,
.next-step-button:hover {
  background-color: #3a5a9f;
}

.front-step-button {
  background-color: #4a6baf;
  color: white;
  border: none;
  border-radius: 4px;
  padding: 10px 20px;
  cursor: pointer;
  font-size: 16px;
  transition: background-color 0.3s;
  margin-right: 20px;
}

.front-step-button:hover {
  background-color: #3a5a9f;
}

/* 筛选类型样式 */
.filter-type-selection {
  margin-bottom: 20px;
}

.section-title {
  font-weight: bold;
  margin-bottom: 10px;
}

.filter-type-list {
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
}

.filter-type-item {
  display: flex;
  align-items: center;
  gap: 5px;
}

/* 智能体选择区域样式 */
.weight-selection {
  margin-bottom: 20px;
}

.weight-creator,
.time-sort {
  display: flex;
  align-items: center;
  gap: 10px;
}

.weight-creator select,
.time-sort select {
  padding: 5px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.weight-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 15px;
}
.weight-title{
  margin-left: 35%;
}
.el-switch {
  margin-left: 40%;
  height: 25px;
}
.weight-header {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 8px;
}

.weight-info {
  font-size: 14px;
  color: #666;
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

.step-divider{
  margin-left: -50%;
}

.divider-line img{
  width: 100%;
  margin-bottom: 20px;

}

.weight-selection-container{
  width: 60%;
  margin-right: 10%;
}

/* 步骤区域样式 */
.steps-area {
  display: flex;
  flex-direction: column;
  margin-bottom: 20px;
  padding-left: 20px;
  flex: 1;
  margin-right: 20px;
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
  width: 60px;
  height: 60px;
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
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 300px;
}

.file-size {
  font-size: 12px;
  color: #909399;
}
/* 算法设置步骤样式 */
.algorithm-setup {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  margin-bottom: 20px;
  flex: 4;
  margin-right: 5%;
  margin-left: 5%;
}

.algorithm-selection-area {
  display: flex;
  align-items: center;
  gap: 20px;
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

.section-title {
  font-weight: bold;
  margin-bottom: 10px;
  margin-right: 10%;
}

.param-scheme-list,
.weight-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 15px;
  margin-bottom: 20px;
  margin-right: 10%;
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

.param-scheme-detail {
  color: #4a6baf;
  cursor: pointer;
  text-align: right;
}

.filter-type-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 20px;
  margin-right: 10%;
}

.weight-filter-area {
  display: flex;
  gap: 20px;
  margin-bottom: 15px;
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

.weight-radio {
  display: flex;
  align-items: center;
  margin-left: 0;
}

.weight-radio > span {
  white-space: nowrap;
  margin-right: 10px;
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

.filter-row {
  display: flex;
  align-items: center;
}

.filter-row > span {
  min-width: 120px;
  text-align: left;
}

</style>
