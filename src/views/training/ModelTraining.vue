<script setup>
import { ref, reactive, onMounted , onBeforeUnmount} from 'vue'
import { useRouter } from 'vue-router'
import { wsManager } from '../../utils/websocket'
import { ElMessage, ElMessageBox} from 'element-plus'
import * as Common from '../../utils/common.js'
import { ERR_CODE } from '../../utils/constants.js'

// 路由
const router = useRouter()

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

let count = 0

// 获取当前时间
const currentTime = ref('')

function handleSubmit(next) {
     
  console.log('点击按钮')
  //模拟异步请求    
  handleStartTrain().then(() => {
    next()
  })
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

const handleRadioClick = (weightId) => {
  if (selectedWeight.value === weightId) {
    selectedWeight.value = null;
  }
};
    // 当前步骤
const currentStep = ref(1) // 1: 算法设置, 2: 数据集选择

// 数据集列表
const datasetList = ref([])

// 选中的数据集
const selectedDataset = ref('')

// WebSocket datasets
const datasets = ref([])
const timeSort = ref('latest')
const currentDataset = ref([])
const filterDialogVisible = ref(false)

// 添加参数弹窗状态
const showAddParamDialog = ref(false)

const showSchemeSelection = ref(false)

// 新参数表单数据
const newParam = reactive({
  epoch: '',
  config: '',
  batch_size: ''
})

// 提交新参数
const submitNewParam = async () => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    
    const algorithmId = algorithmList.value.find(item => item.name === selectedAlgorithm.value)?.id
    
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'save_customparam',
      params: {
        isNew: true,
        paramID: -1,
        paramContent: {
          epoch: newParam.epoch,
          config: newParam.config,
          batch_size: newParam.batch_size
        },
        algorithmID: algorithmId
      },
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    console.log(requestData)
    const response = await wsManager.sendMessage(requestData)
    console.log(response)
    if (response.status === 1) {
      if (response.params.paramID > 0) {
      paramSchemeList.value.push({
        id: response.params.paramID,
        name: newParam.name,
        describe: newParam.description,
        isCustom: true
      })
      ElMessage.success('参数保存成功')
    } else {
      ElMessage.error('参数保存失败')
    }
    
    showAddParamDialog.value = false
    // 重置表单
    Object.assign(newParam, {
      name: '',
      description: '',
      epoch: '',
      config: '',
      batch_size: ''
      })
    }
    
  } catch (error) {
    console.error('保存参数失败:', error)
    ElMessage.error('保存参数失败')
  }
}

const weightType = ref('')
const networkScale = ref('')
const networkScaleOptions = ref([])
const isWeightTypeNone = ref(true)
// 权重选项
const weightOptions = [
  { value: 'preset', label: '预设权重' },
  { value: 'user', label: '用户创建权重',
    children: [
      { value: 'completed', label: '已完成' },
      { value: 'incompleted', label: '未完成' }
    ]
  },
  { value: 'none', label: '无' }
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
    
    isWeightTypeNone.value = false 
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
    
    } else if (selectedValues[0] === 'none'){
      requestData.params.type = selectedValues[0]
      requestData.operation = 'get_networkscale_list'
      const response = await wsManager.sendMessage(requestData, '预设权重')
      if (response.status !== ERR_CODE.SUCCESS || response.isNull) {
        ElMessage.error('设置权重类别失败')
        return
      }
      networkScaleOptions.value = response.params.networkScaleList.map(item => ({
        label: item,
        value: item
      }))

      isWeightTypeNone.value = true 
    } else {
      ElMessage.error('非法选项');
      return;
    }
  } catch (error) {
    console.error('处理权重类型选择时出错:', error);
  }
};

// 算法列表
const algorithmList = ref([])

// 选中的算法
const selectedAlgorithm = ref('')

// 智能体说明
const algorithmScene = ref('')

// 参数方案列表
const paramSchemeList = ref([])

// 选中的参数方案
const selectedParamScheme = ref('')

const selectedWeight = ref('')

// 筛选类型列表
const filterTypeList = ref([
  { id: 1, name: '筛选类型1' },
  { id: 2, name: '筛选类型2' },
  { id: 3, name: '筛选类型3' },
  { id: 4, name: '筛选类型4' },
  { id: 5, name: '筛选类型5' },
  { id: 6, name: '筛选类型6' }
])

// 选中的筛选类型
const selectedFilterTypes = ref([])

// 智能体列表
const weightList = ref([])

// 智能体创建用户
const weightCreator = ref('')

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
    const response = await wsManager.sendMessage(requestData, '切换智能体可见性');
    
    console.log("weight.isPrivate before change", weight.isPrivate)
    if (response.status === 1) {
      ElMessage.success('智能体可见性切换成功');
      // weight.isPrivate = !weight.isPrivate;
    } else {
      ElMessage.error('智能体可见性切换失败');
      // 恢复原状态
      weight.isPrivate = !weight.isPrivate;
    }
    console.log("weight.isPrivate after change", weight.isPrivate)
  } catch (error) {
    ElMessage.error('请求失败：' + error.message);
    // 恢复原状态
    weight.isPrivate = !weight.isPrivate;
  }
}

// 用户列表
const userList = ref([])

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
    
    const response = await wsManager.sendMessage(requestData, "获取算法列表")
    // wsManager.ws.send(JSON.stringify({
    //   operation: 'get_algorithmlist'
    // }))
    // const messageHandler = (event) => {
    //   const response = JSON.parse(event.data)
    //   if (response.operation === 'get_algorithmlist' && !response.isNull) {
    //     algorithmList.value = response.algorithmList
    //     wsManager.ws.removeEventListener('message', messageHandler)
    //   }
    // }
    // alert(response.status)
    if (response.status === 1)
    {
      // alert(response.status)
      algorithmList.value = response.params.algorithmList
    }
    ElMessage.success('接收算法列表成功')
    // wsManager.ws.addEventListener('message', messageHandler)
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

// 获取参数方案列表
const getParamSchemeList = async (algorithmId) => {
  try {
    // 模拟API请求
    // 实际项目中应该使用axios等工具发送请求
    // const response = await axios.post('/api', {
    //   operation: 'get_recommendparamlist',
    //   params: {
    //     algorithmID: algorithmId
    //   }
    // })
    
    // // 模拟数据
    // paramSchemeList.value = [
    //   { id: 1, name: '参数方案A', describe: '参数方案A的描述' },
    //   { id: 2, name: '参数方案B', describe: '参数方案B的描述' },
    //   { id: 3, name: '参数方案C', describe: '参数方案C的描述' },
    //   { id: 4, name: '参数方案D', describe: '参数方案D的描述' }
    // ]
  } catch (error) {
    console.error('获取参数方案列表失败:', error)
  }
}

// 获取智能体列表
const getWeightList = async (algorithmId) => {
  try {
    // 模拟API请求
    // 实际项目中应该使用axios等工具发送请求
    // const response = await axios.post('/api', {
    //   operation: 'get_algo_weightlist',
    //   params: {
    //     algorithmID: algorithmId
    //   }
    // })
    
    // 模拟数据
    weightList.value = [
    { id: 1, name: '智能体A', date: '2023/02/06', score: 0.95, creator: '用户X', isPrivate: false },
    { id: 2, name: '智能体B', date: '2023/02/06', score: 0.92, creator: '用户Y', isPrivate: false },
    { id: 3, name: '智能体C', date: '2023/02/06', score: 0.88, creator: '用户X', isPrivate: false }
  ]
  } catch (error) {
    console.error('获取智能体列表失败:', error)
  }
}

// 查看参数方案详情
const viewParamSchemeDetail = async (paramId) => {
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'get_customparam_detail',
      params: {
        paramID: paramId
      },
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    
    const response = await wsManager.sendMessage(requestData)
    
    if (response.isNull === false) {
      // 显示详情弹窗
      // alert(JSON.stringify(response.params.customparamDetail, null, 2))
    } else {
      ElMessage.warning('未找到参数详情')
    }
  } catch (error) {
    console.error('获取参数方案详情失败:', error)
    ElMessage.error('获取参数方案详情失败')
  }
}

// 获取数据集列表
const getDatasetList = async (algorithmId) => {
  try {
    // 模拟API请求
    // 实际项目中应该使用axios等工具发送请求
    // const response = await axios.post('/api', {
    //   operation: 'get_datasetlist',
    //   params: {
    //     algorithmID: algorithmId
    //   }
    // })
    
    // 模拟数据
    return [
      { id: 1, name: '数据集A' },
      { id: 2, name: '数据集B' },
      { id: 3, name: '数据集C' }
    ]
  } catch (error) {
    console.error('获取数据集列表失败:', error)
    return []
  }
}

// 处理算法选择
const handleAlgorithmChange = async () => {
  if (selectedAlgorithm.value) {
    
    const algorithm = algorithmList.value.find(item => item.name === selectedAlgorithm.value)
    const algorithmId = algorithm?.id
    if (algorithmId) {
      algorithmScene.value = algorithm.describe || ''
      showSchemeSelection.value = true
      try {
        if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
          await wsManager.connect()
        }
        
        // 获取参数方案列表
        const paramRequestData = {
          requestID: Date.now().toString(),
          operation: 'get_paramlist',
          params: {
            algorithmID: algorithmId
          },
          uid: localStorage.getItem('uid') || '',
          authToken: localStorage.getItem('authToken') || ''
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
        
        // 发送请求
        // const [paramResponse, userResponse, weightResponse] = await Promise.all([
        //   wsManager.sendMessage(paramRequestData),
        //   wsManager.sendMessage(userRequestData),
        //   wsManager.sendMessage(weightRequestData)
        // ])
        console.log(paramRequestData)
        console.log(userRequestData)
        console.log(weightRequestData)
        const paramResponse = await wsManager.sendMessage(paramRequestData)
        const userResponse = await wsManager.sendMessage(userRequestData)
        const weightResponse = await wsManager.sendMessage(weightRequestData)
        
        // alert(1)
        if (paramResponse.status === 1) {
          paramSchemeList.value = [
            ...paramResponse.params.paramrecommendList.map(item => ({...item, isCustom: false})),
            ...paramResponse.params.paramcustomList.map(item => ({...item, isCustom: true}))
          ]
        }
        // alert(1)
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
// 防抖：记录上次点击时间戳
const lastClickTime = ref(0);
// 处理下一步按钮点击
const handleNextStep = async () => {
  const now = Date.now();
  // 2秒内重复点击则忽略
  if (now - lastClickTime.value < 1000) return;
  lastClickTime.value = now;
  console.log("点击按钮handleNextStep")
  if (currentStep.value === 1) {
    if (!selectedAlgorithm.value) {
      ElMessage.error('请先选择算法')
      return
    }
    if (!selectedParamScheme.value) {
      ElMessage.error('请先选择参数方案')
      return
    }
    // console.log("selectedWeight.value", selectedWeight.value)
    // console.log("selectedParamScheme.value", weightList.value)

    try {
      if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
        await wsManager.connect()
      }
      
      const requestData = {
        requestID: Date.now().toString(),
        operation: 'get_labeled_dataset_list',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || ''
      }
      const response = await wsManager.sendMessage(requestData, '获取数据集列表')
      if (response.status === 1) {
        datasetList.value = response.params.datasetList
        currentStep.value = 2
      } else {
        ElMessage.error('获取数据集列表失败')
      }
    } catch (error) {
      console.error('获取数据集列表失败:', error)
      ElMessage.error('获取数据集列表失败')
    }
  }
}
// 返回主页
const goToHome = () => {
  router.push('/')
}
// 处理开始训练按钮点击
const handleStartTrain = async () => {
  if (!selectedDataset.value) {
    ElMessage.error('请选择数据集')
    return
  }

  const algorithmId = algorithmList.value.find(item => item.name === selectedAlgorithm.value)?.id
  const paramId = paramSchemeList.value.find(item => item.id === selectedParamScheme.value)?.id
  const weightId = weightList.value.find(item => item.id === selectedWeight.value)?.id

  // console.log('selectedAlgorithm.value:', selectedAlgorithm.value)
  // console.log('selectedParamScheme.value:', selectedParamScheme.value)
  // console.log('selectedWeight.value:', selectedWeight.value)
  // console.log('algorithmList.value:', algorithmList.value)
  // console.log('paramSchemeList.value:', paramSchemeList.value)
  // console.log('weightList.value:', weightList.value)
  // console.log('algorithmId:', algorithmId)
  // console.log('paramId:', paramId)
  // console.log('weightId:', weightId)
  try {
    if (!wsManager.ws || wsManager.ws.readyState !== WebSocket.OPEN) {
      await wsManager.connect()
    }
    
    const requestData = {
      requestID: Date.now().toString(),
      operation: 'start_train',
      params: {
        algorithmID: algorithmId,
        paramType: paramSchemeList.value.find(item => item.id === paramId)?.isCustom ? 'custom' : 'recommend',
        paramID: paramId,
        weightID: weightId,
        datasetID: selectedDataset.value,
        weightType: weightType.value,
        networkScale: networkScale.value,
      },
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }

    // console.log('requestData:', requestData)
    const response = await wsManager.sendMessage(requestData, '开始训练')
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('后端无法访问：' + response.state)
      return
    }
    router.push('/training')
  
  } catch (error) {
    console.error('开始训练失败:', error)
    ElMessage.error('开始训练失败')
  }
}

// // 过滤智能体列表
// const filteredWeightList = computed(() => {
//   let result = [...weightList.value]
  
//   // 按创建用户筛选
//   if (weightCreator.value) {
//     result = result.filter(item => item.creator === weightCreator.value)
//   }
  
//   // 按时间排序
//   if (timeSort.value === '时间正序') {
//     result.sort((a, b) => new Date(a.date) - new Date(b.date))
//   } else {
//     result.sort((a, b) => new Date(b.date) - new Date(a.date))
//   }
  
//   return result
// })

const getTrainState = async () => {
    const requestData = {
      operation: 'get_train_state',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
    }
    
    const response = await wsManager.sendMessage(requestData, '获取训练状态')
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('获取训练状态失败') 
      return
    }
   
    // 如果是训练管理按钮，检查训练状态
    if (response.params.state === 0) {
      getAlgorithmList() // 获取算法列表
    } 
    else if (response.params.state === 1 ) {
      ElMessageBox.alert(
        `训练正在进行中，点击确定跳转到训练页面`,
        '',
        {
          confirmButtonText: '确定',
          showClose: false
        }
      ).then(() => {
        router.push('/training')
      })
    }
    else if (response.params.state === 2) {
      ElMessageBox.alert(
        `训练已完成，点击确定跳转到训练页面`,
        '',
        {
          confirmButtonText: '确定',
          showClose: false
        }
      ).then(() => {
        router.push('/training')
      })
    } else if (response.params.state === 3) {
      ElMessageBox.alert(
        `训练过程出现错误，确定返回创建页面`,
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

onMounted(() => {
  // document.addEventListener('click', handleDocumentClick)
  initWebSocket()

  // 获取训练状态
  getTrainState()

  // 添加WebSocket消息监听
  const messageHandler = (event) => {
    const response = JSON.parse(event.data)
    if (response.operation === 'dataheartbeat') {
      // 转换数据格式
      datasets.value = response.params.map(item => ({
        datasetId: item.id,
        name: item.id,
        status: item.status,
        progress: item.progress,
        lastModified: item.last_modified,
        size: item.size,
        attribute: item.attribute
      }))
      
      // 检查当前数据集ID是否匹配
      if (currentDataset.value && filterDialogVisible.value) {
        const matchedDataset = response.params.find(item => item.id === currentDataset.value.datasetId)
        if (matchedDataset && matchedDataset.status === 'autofiltering') {
          autoFilterProgress.value = matchedDataset.progress
        }
      }
    }
  }
  
  if (wsManager.ws) {
    wsManager.ws.addEventListener('message', messageHandler)
  }
  
  // 保存handler引用以便卸载时移除
  window._currentMessageHandler = messageHandler
})

onBeforeUnmount(() => {
  // document.removeEventListener('click', handleDocumentClick)
  // 移除WebSocket消息监听
  if (wsManager.ws && window._currentMessageHandler) {
    wsManager.ws.removeEventListener('message', window._currentMessageHandler)
    delete window._currentMessageHandler
  }
})

// 在setup函数中添加
// const handleDocumentClick = (event) => {
//   if (contextMenuVisible.value && !event.target.closest('.context-menu')) {
//     contextMenuVisible.value = false
//   }
// }
// 页面加载时获取算法列表

onMounted(() => {
  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000)  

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
        <div class="training-main">
          <!-- 标题区域 -->
          <div class="title-area">
            <div class="title">
              <img src="/pic/trainingManagement/模型训练-正常.png" alt="模型训练">
              <span>训练任务创建</span>
            </div>
          </div>

          <!-- 虚线分隔线 -->
          <div class="divider-line">
            <img src="/pic/trainingManagement/虚线横向.png" alt="分隔线">
          </div>
        </div>
        <div class="steps-container">
          <!-- 步骤区域 -->
          <div class="steps-area">
            <div class="step">
              <div class="step-icon">
                <img src="/pic/trainingManagement/1-正常.png" alt="步骤1">
              </div>
              <span>算法设置</span>
              <div class="step-arrow" v-if="currentStep === 1">
                <img src="/pic/trainingManagement/步骤-箭头.png" alt="箭头">
              </div>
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
              <span>数据集选择</span>
              <div class="step-arrow" v-if="currentStep === 2">
                <img src="/pic/trainingManagement/步骤-箭头.png" alt="箭头">
              </div>
            </div>
          </div>
          <div class="algorithm-and-button" v-if="currentStep === 1">
            <div class="algorithm-setup" v-if="currentStep === 1"> <!-- 算法设置步骤 -->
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
              
              <!-- 参数方案选择 -->
              <div class="param-scheme-selection" v-if="showSchemeSelection">
                <div class="section-title">方案选择：</div>
                <div class="param-scheme-list">
                  <div class="param-scheme-item" v-for="scheme in paramSchemeList" :key="scheme.id">
                    <div class="param-scheme-header">
                      <input type="radio" :id="`scheme-${scheme.id}`" name="paramScheme" :value="scheme.id" v-model="selectedParamScheme">
                      <label :for="`scheme-${scheme.id}`">参数方案{{ scheme.name }}</label>
                    </div>
                    <div class="param-scheme-desc">{{ scheme.describe }}</div>
                    <div class="param-scheme-detail" v-if="scheme.isCustom" @click="viewParamSchemeDetail(scheme.id)">查看详情</div>
                  </div>
                  <div class="param-scheme-item">
                    <div class="add-param-button" @click="showAddParamDialog = true">
                      <div style="display: flex; align-items: center; justify-content: center">
                        <img src="/pic/trainingManagement/plus-80.png" alt="添加参数">
                      </div>
                    </div>
                  </div>
                  
                  <!-- 添加参数弹窗 -->
                  <el-dialog class="param-dialog" v-model="showAddParamDialog" width="30%" title="添加参数">
                    <div class="dialog-content" style="padding: 20px;">
                      <div class="dialog-body" style="display: flex; flex-direction: column; gap: 16px; width: 85%;">
                        <div class="form-item" style="display: flex; align-items: center; gap: 8px;">
                          <label style="width: 100px; text-align: right;">方案名称:</label>
                          <input type="text" v-model="newParam.name" style="flex: 1; padding: 8px; border: 1px solid #dcdfe6; border-radius: 4px;">
                        </div>
                        <div class="form-item" style="display: flex; align-items: center; gap: 8px;">
                          <label style="width: 100px; text-align: right;">方案描述:</label>
                          <textarea v-model="newParam.description" style="flex: 1; padding: 8px; border: 1px solid #dcdfe6; border-radius: 4px; min-height: 80px;"></textarea>
                        </div>
                        <div class="form-item" style="display: flex; align-items: center; gap: 8px;">
                          <label style="width: 100px; text-align: right;">epoch:</label>
                          <input type="number" v-model="newParam.epoch" style="flex: 1; padding: 8px; border: 1px solid #dcdfe6; border-radius: 4px;">
                        </div>
                        <div class="form-item" style="display: flex; align-items: center; gap: 8px;">
                          <label style="width: 100px; text-align: right;">config:</label>
                          <input type="text" v-model="newParam.config" style="flex: 1; padding: 8px; border: 1px solid #dcdfe6; border-radius: 4px;">
                        </div>
                        <div class="form-item" style="display: flex; align-items: center; gap: 8px;">
                          <label style="width: 100px; text-align: right;">batch_size:</label>
                          <input type="number" v-model="newParam.batch_size" style="flex: 1; padding: 8px; border: 1px solid #dcdfe6; border-radius: 4px;">
                        </div>
                      </div>
                      <div class="dialog-footer" style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 20px;">
                        <button @click="showAddParamDialog = false" style="padding: 8px 16px; background: #f5f7fa; border: 1px solid #dcdfe6; border-radius: 4px;">取消</button>
                        <button @click="submitNewParam" style="padding: 8px 16px; background: #409eff; color: white; border: none; border-radius: 4px;">确定</button>
                      </div>
                    </div>
                  </el-dialog>
                </div>
              </div>
              
              <!-- 筛选类型 -->
              <!-- <div class="filter-type-selection">
                <div class="section-title">筛选类型：</div>
                <div class="filter-type-list">
                  <div class="filter-type-item" v-for="type in filterTypeList" :key="type.id">
                    <input type="checkbox" :id="`type-${type.id}`" :value="type.id" v-model="selectedFilterTypes">
                    <label :for="`type-${type.id}`">筛选类型{{ type.id }}</label>
                  </div>
                </div>
              </div> -->
              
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
                    <div v-if="isWeightTypeNone" class="weight-radio">
                      <span>单选选项：</span>
                      <el-select v-model="networkScale" placeholder="请选择">
                        <el-option
                          v-for="item in networkScaleOptions"
                          :key="item.value"
                          :label="item.label"
                          :value="item.value">
                        </el-option>
                      </el-select>
                    </div>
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
                        <input type="radio" v-model="selectedWeight" :id="`weight-${weight.id}`" name="weight" :value="weight.id" @click="handleRadioClick(weight.id)">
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

            <!-- 下一步按钮 -->
            <div class="next-step-button" v-if="currentStep === 1"
                @mouseenter="handleMouseEnter('nextStep')"
                @mouseleave="handleMouseLeave('nextStep')"
                @mousedown="handleMouseDown('nextStep')"
                @mouseup="handleMouseUp('nextStep')"
                @click="handleNextStep">
              下一步
            </div>
          </div>

          <!-- 数据集选择步骤 -->
          <div class="dataset-selection" v-if="currentStep === 2">
            <!-- 数据集选择内容 -->
            <div class="dataset-content">
              <div class="dataset-list">
                <div class="dataset-item" v-for="dataset in datasetList" :key="dataset.id">
                  <input type="radio" :id="`dataset-${dataset.id}`" name="dataset" :value="dataset.id" v-model="selectedDataset">
                  <label :for="`dataset-${dataset.id}`">{{ dataset.name }}</label>
                </div>
              </div>
            </div>
            
            <!-- 按钮区域 -->
            <div class="button-area">
              <!-- 上一步按钮 -->
              <div class="prev-step-button"
                  @mouseenter="handleMouseEnter('prevStep')"
                  @mouseleave="handleMouseLeave('prevStep')"
                  @mousedown="handleMouseDown('prevStep')"
                  @mouseup="handleMouseUp('prevStep')"
                  @click="currentStep = 1"
                  >
                  上一步
              </div>
              
              <!-- 开始训练按钮 -->
              <div class="start-train-button"
                  @mouseenter="handleMouseEnter('startTrain')"
                  @mouseleave="handleMouseLeave('startTrain')"
                  @mousedown="handleMouseDown('startTrain')"
                  @mouseup="handleMouseUp('startTrain')"
                  @click="handleStartTrain">
                开始训练
              </div>
            </div>
          </div>
        </div>  
      </div>
    </div>
  </div>
</template>

<style scoped>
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
  position: relative;
  height: auto;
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

.task-import-button {
  cursor: pointer;
}

.task-import-button img {
  height: 40px;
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
  right: 57%;
  top: 50%;
  transform: translateY(-50%);
}

.step-check img {
  width: 20px;
  height: 20px;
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
  margin-bottom: 15px;
  margin-right: 10%;
}

.weight-filter-area span {
  min-width: 100px;
  display: inline-block;
}

.weight-filter-area .el-select {
  width: 200px;
}

.filter-row {
  margin-bottom: 15px;
  display: flex;
  align-items: center;
}

.filter-row > span {
  min-width: 120px;
  text-align: left;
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

/* 数据集选择步骤样式 */
.dataset-selection {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  margin-bottom: 20px;
  position: relative;
  min-height: 400px;
  flex: 5;
}

.dataset-content {
  margin-bottom: 60px;
}

.dataset-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 15px;
  padding: 20px;
}

.dataset-item {
  display: flex;
  align-items: center;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.dataset-item input[type="radio"] {
  margin-right: 10px;
}

.button-area {
  position: absolute;
  bottom: 20px;
  right: 20px;
  display: flex;
  gap: 20px;
}

/* 下一步按钮样式 */
.next-step-button {
    width: 60px;
    height: 20px;
    margin-left: 95%;
}

.next-step-button img {
  height: 40px;
}
.next-step-button,
.prev-step-button,
.start-train-button {
  background-color: #4a6baf;
  color: white;
  padding: 10px 20px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.3s;
}
.next-step-button:hover,
.prev-step-button:hover,
.start-train-button:hover {
  background-color: #3a5a9f;
}

.steps-container {
  display: flex;
  gap: 20px;
  margin-bottom: 20px;
  background-color: white;
  height: auto;
}
/* 推理演示主体区域 */
.training-main {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.step-divider{
  margin-left: -50%;
}

.divider-line img{
  width: 100%;
  margin-bottom: 20px;

}

.add-param-button img{
  width: 20%;
  height: 20%;
}

.weight-title{
  margin-left: 35%;
}

.el-switch {
  margin-left: 40%;
  height: 25px;
}

.algorithm-and-button {
  background-color: white;
  border-radius: 5px;
  padding: 20px;
  margin-bottom: 20px;
  flex: 4;
  margin-right: 5%;
  margin-left: 5%;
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

</style>
