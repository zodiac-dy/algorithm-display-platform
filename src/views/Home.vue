<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { logger } from '../utils/logger'
import { wsManager } from '../utils/websocket'
import { ERR_CODE } from '../utils/constants.js'
import * as Constant from '../utils/constants.js'
import * as MouseEvent from '../utils/mouseEvent.js'
import * as Common from '../utils/common.js'
import * as ElIcons from '@element-plus/icons-vue'
import { cloneDeep } from 'lodash';
import { ElMessageBox, ElMessage, ElDialog, ElInput, ElTable, ElTableColumn } from 'element-plus'

const props = defineProps({
  isRelogin: {
    type: Boolean,
    default: false
  }
})

let systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称

// 获取当前时间
const currentTime = ref('')

// 按钮状态
const buttonList = ['home', 'user', 'dataImport', 'dataManage', 'dataAnnotation', 'trainManage', 
                      'abilityAssess', 'modelInference', 'settings', 'login']
const buttonStates = ref({})
  buttonList.forEach(buttonName => {
  MouseEvent.initButtonData(buttonStates.value, buttonName)
})

// 行按钮状态
const rowButtonStates = ref({})

const BUTTON_OP_MAP = {
  'dataManage': { destination: 0, targetPath: '/data-management' },
  'dataAnnotation': { destination: 1, targetPath: '/data-annotation' },
  'trainManage': { destination: 2, targetPath: '/model-training' },
  'modelInference': { destination: 3, targetPath: '/inference-demo' },
  'abilityAssess': { destination: 4, targetPath: '/ability-access' },
}

const getInferenceState = async () => {
  const requestData = {
    operation: 'get_inference_state',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
  }

  const response = await wsManager.sendMessage(requestData, '获取推理状态')
  if (response.status !== ERR_CODE.SUCCESS) {
    // ElMessage.error('获取推理状态失败') 
    return
  }
}

// 鼠标事件处理, 首页点击按钮特殊，单独处理
const handleMouseUp = async (button) => {
  MouseEvent.onUpButton(buttonStates.value, button)

  if (button === 'modelInference') {
    await getInferenceState()   
  } else if (button === 'abilityAssess') {
    const accessStatus = sessionStorage.getItem('currentAccessStatus')
    if (accessStatus === 'accessing' || accessStatus === 'finished') {
      router.push('/start-access')
      return
    }
  } else if (button === 'login') {
    openLoginDialog()
    return
  }
  
  // 获取功能域对应的编号
  let button_op = BUTTON_OP_MAP[button] 
  if (!button_op) {
    console.error('按钮类型有误, button=', button)
    return
  }

  try { 
    let destination = button_op.destination
    
    // 模拟回包，发送跳转请求
    let response = {
      operation:"user_jump",
      uid:localStorage.getItem('uid') || '',
      params:{ destination },
      status: 1
    }
    
    // 构建跳转请求
    const requestData = {
      operation: 'user_jump',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: { destination }
    }
    
    if (!Constant.ENV_TEST_MODE) {
      response = await wsManager.sendMessage(requestData, '用户跳转')
    } 

    // 根据返回状态处理跳转, 1=允许跳转, 0=需要登录, 2=权限不足
    if (response.status === ERR_CODE.SUCCESS) {
      router.push(button_op.targetPath)
    } else if (response.status === ERR_CODE.NOT_LOGIN) {
      if(confirm('您尚未登录，请登录后再操作')) {
        this.$router.push('/relogin?relogin=true')
      }
    } else if (response.status === ERR_CODE.AUTO_LIMIT) {
      alert(`当前操作权限不足`)
    }
  } catch (error) {
    console.error('跳转请求失败:', error)
    // alert('跳转请求失败，请稍后重试')
  }
}

// 路由
const router = useRouter()

// 登录、注册弹窗显示状态
const showLoginDialog = ref(false)
const showRegisterDialog = ref(false)

// 用户登录信息
const loginForm = reactive({
  username: '',
  password: '',
  rememberPassword: false
})

// 用户注册信息
const registerForm = reactive({
  username: '',
  password: '',
  confirmPassword: '',
  role: '访客',
})

// 错误信息
const errorMessage = ref('')
// 注册错误信息
const registerErrorMessage = ref('')

// 打开登录弹窗
const openLoginDialog = () => {
  logger.clearLogs()
  showLoginDialog.value = true
  errorMessage.value = ''
  loginForm.username = ''
  loginForm.password = ''
}

// 关闭登录弹窗
const closeLoginDialog = () => {
  showLoginDialog.value = false
}

// 打开注册弹窗
const openRegisterDialog = () => {
  showLoginDialog.value = false
  showRegisterDialog.value = true
  registerErrorMessage.value = ''
  registerForm.username = ''
  registerForm.password = ''
  registerForm.confirmPassword = ''
  registerForm.role = '访客'
}

// 个人设置相关
const ROLE_OPTIONS = ref([
  { value: 1, label: '数据管理员' },
  { value: 2, label: '算法管理员' },
  { value: 3, label: '标注员' },
  { value: 4, label: '访客' },
])

const personalSettingsDialogVisible = ref(false)
const activeSettingTab = ref('sysInfo')
const personalSettingTabs = [
  { key: 'SysInfo', label: '系统信息' },
  { key: 'DataArea', label: '数据管理' },
  { key: 'LabelArea', label: '数据标注' },
  { key: 'TrainArea', label: '模型训练' },
  { key: 'InferenceArea', label: '模型推理' },
  { key: 'ValArea', label: '能力评估' },
];
const personSettings = ref({
  SysInfo: { name: '瑶光', version: '0.0.1' },
  DataArea: { frame_interval: 1 },
  LabelArea: { 
    audit_font: '中文', 
    audit_font_options: [
      { value: '中文', label: '中文' },
      { value: '英文', label: '英文' }
    ],
    audit_fontsize: 1 
  }
})
const personSettingsCache = ref({})

// 用户管理相关
const editingUsers = ref({})
const userManagerDialogVisible = ref(false)
const userData = ref([
  { uid: 1, name: '名字1', createtime: '2024-09-01', charactor: 1 },
  { uid: 2, name: '名字2', createtime: '2024-10-01', charactor: 2 },
  { uid: 3, name: '名字3', createtime: '2024-11-01', charactor: 3 },
  { uid: 4, name: '名字4', createtime: '2024-12-01', charactor: 4 },
])
const userDataCache = ref([])

const loadXML = async () => {
  // 从配置文件读取IP地址
  const response = await fetch('/config.xml');
  const xmlText = await response.text();
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
  const ip = xmlDoc.querySelector('server ip').textContent || '192.168.1.16'; // 默认值防止配置缺失
  // const port = xmlDoc.querySelector('server port').textContent || '8000'; // 默认值防止配置缺失
  // const gateway = xmlDoc.querySelector('server gateway').textContent || 'projectimmi';
  const name = xmlDoc.querySelector('name').textContent || '瑶光';
  sessionStorage.setItem('systemName', name);
  sessionStorage.setItem('ip', ip)
}

// 关闭注册弹窗
const closeRegisterDialog = () => {
  showRegisterDialog.value = false
}

// 登录处理
const handleLogin = async () => {
  try {
    // 构建请求数据
    const requestData = {
      operation: 'user_login',
      uid: loginForm.username,
      params: {
        id: loginForm.username,
        password: loginForm.password
      }
    }

    // 记录请求日志
    await logger.logRequest({
      operation: 'user_login',
      url: 'login',
      method: 'POST',
      data: requestData
    })

    // console.log(logger.getStoredLogs(requestData.operation))
    // 使用全局wsManager发送登录请求
    const response = await wsManager.sendMessage(requestData, '登录')
    // 记录响应日志
    await logger.logResponse({
      status: response.status,
      data: response
    })

    // 处理响应
    if (response.status !== ERR_CODE.SUCCESS) {
      errorMessage.value = '密码错误，请重新输入！'
      return 
    }

    // 登录成功
    closeLoginDialog()
    // 保存用户名和token到localStorage
    localStorage.setItem("username", loginForm.username)
    localStorage.setItem("uid", response.uid)
    localStorage.setItem("authToken", response.authToken)
    localStorage.setItem("isAdmin", response.params.charactor === '0')
  } catch (error) {
    await logger.logError(error)
    console.error('登录请求失败:', error)
    errorMessage.value = '登录请求失败，请稍后重试！'
  }
}

// 打开注册页面
const handleRegister = () => {
  openRegisterDialog()
}

const handleLogout = async () => {
  try {
    localStorage.setItem("authToken", '')
    localStorage.setItem("username", '')

    const requestData = {
      operation: 'user_logout',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    wsManager.sendMessage(requestData, '用户登出')

    window.location.reload()
  } catch (error) {
    await logger.logError(error)
    console.error('登出请求失败:', error)
    errorMessage.value = '登出请求失败，请稍后重试！'
  }
}

const getLoginStatus = () => {
  return localStorage.getItem("authToken") !== '' 
}

const isAdmin = () => {
  return localStorage.getItem("isAdmin") === 'true'
}

// 处理重新登录逻辑
const getLoginUserName = () => {
  return localStorage.getItem("username") || ''
}

// 提交注册
const submitRegister = async () => {
  // 验证密码是否一致
  if (registerForm.password !== registerForm.confirmPassword) {
    registerErrorMessage.value = '两次输入的密码不一致！'
    return
  }
  
  try {
    const requestData = {
      operation: 'user_register',
      uid: localStorage.getItem('uid') || '',
      params: {
        username: registerForm.username,
        password: registerForm.password,
        charactor: registerForm.role
      }
    }
    const response = await wsManager.sendMessage(requestData, '注册新用户')
    if (response.status === ERR_CODE.SUCCESS) {
      ElMessage.success('注册新用户成功')
      closeRegisterDialog()

      const userManagerRequestData = {
        operation: 'user_manager',
        uid: localStorage.getItem('uid') || '',
        authToken: localStorage.getItem('authToken') || ''
      }

      const userManagerResponse = await wsManager.sendMessage(userManagerRequestData, '获取用户列表')
      userData.value = userManagerResponse.params 
      userDataCache.value = cloneDeep(userData.value)

      // 为新用户初始化按钮状态
      userDataCache.value.forEach(user => {
        if (!rowButtonStates.value[user.uid]) {
          rowButtonStates.value[user.uid] = {}
          MouseEvent.initButtonData(rowButtonStates.value[user.uid], 'edit')
          MouseEvent.initButtonData(rowButtonStates.value[user.uid], 'delete')
        }
      })
    } else {
      ElMessage.error('注册新用户失败, 错误码：' + response.status)
    }
  } catch (error) {
    await logger.logError(error)
    console.error('注册请求失败:', error)
    registerErrorMessage.value = '注册请求失败，请稍后重试！'
  }
}

// 打开个人设置
const getPersonalSettings = async () => {
  try {
    const requestData = {
      operation: 'getconfig',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    
    const response = await wsManager.sendMessage(requestData, '获取个人设置')
    personSettings.value = response.params 
    personSettingsCache.value = cloneDeep(personSettings.value)
    personalSettingsDialogVisible.value = true
  } catch (error) {
    await logger.logError(error)
    console.error('获取个人设置:', error)
    errorMessage.value = '获取个人设置失败，请稍后重试！'
  }
}

// 更改个人设置
const updatePersonalSettings = async () => {
  try {
    const key = activeSettingTab.value
    if (!key || !personSettingsCache.value[key] || !personSettings.value[key]) {
      ElMessage.error('参数错误')
      return 
    }

    const params = cloneDeep(personSettings.value); 
    params[key] = personSettingsCache.value[key];

    const requestData = {
      operation: 'setconfig',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || '',
      params: params
    }
    
    const response = await wsManager.sendMessage(requestData, '更新个人设置')
    if (response.status !== ERR_CODE.SUCCESS) {
      ElMessage.error('更新偏好设置失败')
      return
    }

    ElMessage.success('更新偏好设置成功')
    personSettings.value[key] = cloneDeep(personSettingsCache.value[key])
    personalSettingsDialogVisible.value = false

  } catch (error) {
    await logger.logError(error)
    console.error('更新个人设置:', error)
    errorMessage.value = '更新个人设置失败，请稍后重试！'
  }
}

// 打开用户管理
const getUserData = async () => {
  try {
    const requestData = {
      operation: 'user_manager',
      uid: localStorage.getItem('uid') || '',
      authToken: localStorage.getItem('authToken') || ''
    }
    
    const response = await wsManager.sendMessage(requestData, '获取用户列表')
    userData.value = response.params 
    userDataCache.value = cloneDeep(userData.value)
    userManagerDialogVisible.value = true
  
    // 在获取任务列表后初始化 
    userDataCache.value.forEach(user => { 
      if (!rowButtonStates.value[user.uid]) { 
        rowButtonStates.value[user.uid] = {} 
        MouseEvent.initButtonData(rowButtonStates.value[user.uid], 'edit') 
        MouseEvent.initButtonData(rowButtonStates.value[user.uid], 'delete') 
      } 
    }) 
  } catch (error) {
    await logger.logError(error)
    console.error('获取用户列表:', error)
    errorMessage.value = '获取用户列表，请重试！'
  }
}

// 测试变化 
const handleFrameIntervalChange = () => {
  console.log('personSettingsCache.value=', personSettingsCache.value)
  console.log('personSettings.value=', personSettings.value)
}

// 编辑用户 
const handleEditUser = (row) => {
  editingUsers.value[row.uid] = true 
}

// 关闭编辑用户 
const handleCloseUserManagerDialog = () => {
  editingUsers.value = {}
}

// 更新用户 
const handleUpdateUser = async(row) => {
  const requestData = {
    operation: 'user_edit',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: { 
      uid:row.uid, 
      name:row.name, 
      charactor:row.charactor, 
    }
  }
  
  const response = await wsManager.sendMessage(requestData, '用户跳转')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('保存用户信息失败')
    return
  }

  ElMessage.success('编辑用户成功')
  editingUsers.value[row.uid] = false 
}

// 删除用户二次确认 
const showDeleteConfirm = (row) => {
  ElMessageBox.confirm(
    `确定要删除用户【 ${row.name} 】吗?`,
    '',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    }
  ).then(() => {
    handleDeleteUser(row);
  }).catch(() => {
  });
}

const handleDeleteUser = async (row) => {
  const requestData = {
    operation: 'user_delete',
    uid: localStorage.getItem('uid') || '',
    authToken: localStorage.getItem('authToken') || '',
    params: { 
      uid:row.uid, 
    }
  };
  
  const response = await wsManager.sendMessage(requestData, '删除用户')
  if (response.status !== ERR_CODE.SUCCESS) {
    ElMessage.error('删除用户失败')
    return
  }

  // 从userData、userDataCache删除对应的用户
  const cacheIndex = userDataCache.value.findIndex(user => user.uid === row.uid);
  if (cacheIndex !== -1) {
    userDataCache.value.splice(cacheIndex, 1);
  }
  
  const dataIndex = userData.value.findIndex(user => user.uid === row.uid);
  if (dataIndex !== -1) {
    userData.value.splice(dataIndex, 1);
  }
  
  ElMessage.success('删除用户成功')
}

// 更新时间
onMounted(async () => {
  await loadXML()

  // 更新时间
  Common.updateTime(currentTime)
  setInterval(() => Common.updateTime(currentTime), 1000)

  systemName = sessionStorage.getItem('systemName') // 从 sessionStorage 中获取系统名称
  // console.log("systemName", systemName)
  
  if (props.isRelogin) {
    console.log('触发重新登录流程')
    localStorage.setItem("authToken", '')
    localStorage.setItem("username", '')
    
    // 处理完成后移除relogin参数
    router.replace({ query: { ...router.currentRoute.value.query, relogin: undefined } })
  }
})
</script>

<template>
  <div class="main-container">
    <!-- 主界面 -->
    <div class="main-interface">
      <!-- 主要内容区域 -->
      <div class="main-content">
        <div class="background-image">
          <img src="/pic/3个模块背景.jpg" alt="背景图" class="bg-img">
          
          <!-- 顶部栏 - 移动到蓝色装饰条位置 -->
          <div class="top-bar">
            <!-- Logo和系统名称 -->
            <div class="logo-container">
              <img src="/pic/LOGO.png" alt="Logo" class="logo-img">
              <span class="system-name">{{ systemName }}</span>
            </div>
            
            <!-- 右侧按钮 -->
            <div class="right-buttons">
              <!-- 登录按钮 -->
              <div v-if="getLoginStatus()" class="user-avatar-logout button" style="display: flex; align-items: center; transform: translateX(-50px);">
                <span style="margin-left: 20px;">您好：{{ getLoginUserName() }} </span>
                <el-dropdown>
                  <el-icon style="margin-left: 20px; color: white !important; font-size: 24px"><ElIcons.Setting /></el-icon>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item @click="getPersonalSettings">偏好设置</el-dropdown-item>
                      <el-dropdown-item v-if="isAdmin()" @click="getUserData">用户管理</el-dropdown-item>
                      <el-dropdown-item divided @click="handleLogout">退出登录</el-dropdown-item> 
                    </el-dropdown-menu>
                  </template>
                </el-dropdown> 
              </div>
              <div v-else class="login-button button"
                   @mouseenter="MouseEvent.onEnterButton(buttonStates, 'login')"
                   @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'login')"
                   @mousedown="MouseEvent.onDownButton(buttonStates, 'login')"
                   @mouseup="handleMouseUp('login')">
                <img :src="`/pic/立即登录-${buttonStates.login.typeCN}.png`" alt="立即登录">
              </div>
            </div>
          </div>

          <!-- 5个主要按钮 -->
          <div class="main-buttons">
            <!-- 数据管理按钮 -->
            <div class="data-manage-button main-button"
                 @mouseenter="MouseEvent.onEnterButton(buttonStates, 'dataManage')"
                 @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'dataManage')"
                 @mousedown="MouseEvent.onDownButton(buttonStates, 'dataManage')"
                 @mouseup="handleMouseUp('dataManage')">
              <img :src="`/pic/数据管理-${buttonStates.dataManage.typeCN}.png`" alt="数据管理">
              <span>数据管理</span>
            </div>
            
            <!-- 数据标注按钮 -->
            <div class="data-annotation-button main-button"
                 @mouseenter="MouseEvent.onEnterButton(buttonStates, 'dataAnnotation')"
                 @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'dataAnnotation')"
                 @mousedown="MouseEvent.onDownButton(buttonStates, 'dataAnnotation')"
                 @mouseup="handleMouseUp('dataAnnotation')">
              <img :src="`/pic/数据标注-${buttonStates.dataAnnotation.typeCN}.png`" alt="数据标注">
              <span>数据标注</span>
            </div>

            <!-- 训练管理按钮 -->
            <div class="train-manage-button main-button"
                 @mouseenter="MouseEvent.onEnterButton(buttonStates, 'trainManage')"
                 @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'trainManage')"
                 @mousedown="MouseEvent.onDownButton(buttonStates, 'trainManage')"
                 @mouseup="handleMouseUp('trainManage')">
              <img :src="`/pic/模型训练-${buttonStates.trainManage.typeCN}.png`" alt="模型训练">
              <span>模型训练</span>
            </div>

            <!-- 模型推理按钮 -->
            <div class="model-inference-button main-button"
                 @mouseenter="MouseEvent.onEnterButton(buttonStates, 'modelInference')"
                 @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'modelInference')"
                 @mousedown="MouseEvent.onDownButton(buttonStates, 'modelInference')"
                 @mouseup="handleMouseUp('modelInference')">
              <img :src="`/pic/模型推理-${buttonStates.modelInference.typeCN}.png`" alt="模型推理">
              <span>模型推理</span>
            </div>
            
            <!-- 能力评估按钮 -->
            <div class="ability-assess-button main-button"
                 @mouseenter="MouseEvent.onEnterButton(buttonStates, 'abilityAssess')"
                 @mouseleave="MouseEvent.onLeaveButton(buttonStates, 'abilityAssess')"
                 @mousedown="MouseEvent.onDownButton(buttonStates, 'abilityAssess')"
                 @mouseup="handleMouseUp('abilityAssess')">
              <img :src="`/pic/能力评估-${buttonStates.abilityAssess.typeCN}.png`" alt="能力评估">
              <span>能力评估</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  
  <!-- 登录弹窗 -->
  <div class="login-dialog" v-if="showLoginDialog">
    <div class="dialog-content">
      <div class="dialog-header">
        <span>登录</span>
        <span class="close-button" @click="closeLoginDialog">×</span>
      </div>
      
      <div class="dialog-body">
        <!-- 用户ID输入框 -->
        <div class="input-group">
          <div class="input-icon">
            <img src="/pic/register/ID.png" alt="ID">
          </div>
          <input type="text" v-model="loginForm.username" placeholder="请输入ID">
        </div>
        
        <!-- 密码输入框 -->
        <div class="input-group">
          <div class="input-icon">
            <img src="/pic/register/密码.png" alt="密码">
          </div>
          <input type="password" v-model="loginForm.password" placeholder="••••••••••">
        </div>
        
        <!-- 错误提示 -->
        <div class="error-message" v-if="errorMessage">
          {{ errorMessage }}
        </div>
        
        <!-- 记住密码 -->
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <div class="remember-password" style="display: flex; align-items: center; margin-top: 15px;">
            <input type="checkbox" id="remember" v-model="loginForm.rememberPassword" style="margin-left: 5px; margin-right: 5px;">
            <label for="remember">记住密码</label>
          </div>
        </div>
        
        <!-- 登录按钮 -->
        <div class="login-button-container" style="margin-top: 5px;">
          <button @click="handleLogin">登录</button>
        </div>
      </div>
    </div>
  </div>

  <el-dialog v-model="personalSettingsDialogVisible" title="设置" width="70%" >
    <div class="settings-container">
      <div class="settings-sidebar">
        <div 
          v-for="tab in personalSettingTabs" 
          :key="tab.key"
          class="settings-tab"
          :class="{ 'active': activeSettingTab === tab.key }"
          @click="activeSettingTab = tab.key"
        >
          {{ tab.label }}
        </div>
      </div>
      
      <div class="settings-content">
        <div v-if="activeSettingTab === 'SysInfo'" style="height: 100%; display: flex; flex-direction: column;">
          <h3>系统信息</h3>
          <div class="setting-item" style="display: flex; flex-direction: column; justify-content: space-between; flex-grow: 1;">
            <div>
              <div class="setting-row">
                <h4>版本号</h4>
                <span>{{ personSettingsCache.SysInfo.Version }}</span>
              </div>
              <div class="setting-row">
                <h4>描述信息</h4>
                <span v-html="personSettingsCache.SysInfo.Desription.replace(/\n/g, '<br>')" 
                      style="background-color: #f5f5f5; padding: 8px; display: inline-block; border-radius: 4px;
                             max-height: 100px; overflow-y: auto; width: 100%;">
                </span>
              </div>
            </div>
            <div class="image-row" style="display: flex; gap: 20px; margin-top: auto; justify-content: center;">
              <img src="/pic/icons/logo_yaoguang.jpg" style="width: 15%;" />
              <img src="/pic/icons/logo_navi.jpg" style="width: 15%;" />
            </div>
          </div>
        </div>
        
        <div v-else-if="activeSettingTab === 'DataArea'">
          <h3>数据管理</h3>
          <div class="setting-item">
            <div class="setting-row">
              <h4>视频格式化采样间隔</h4>
              <el-input v-model.number="personSettingsCache.DataArea.frame_interval"
                type="number"
                class="setting-input" 
                min="1"
                step="1"
                @change="handleFrameIntervalChange"
              ></el-input>
            </div>
          </div>
        </div>
        
        <div v-else-if="activeSettingTab === 'LabelArea'">
          <h3>数据标注</h3>
          <div class="setting-item">
            <!-- 字体选择暂时不要 -->
            <!-- <div class="setting-row">
              <h4>审核页面标签字体</h4>
              <el-select v-model="personSettingsCache.LabelArea.audit_font" class="setting-select" placeholder="请选择">
                <el-option
                  v-for="item in personSettingsCache.LabelArea.audit_font_options"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value">
                </el-option>
              </el-select>
            </div>  -->
            <div class="setting-row">
              <h4>字体大小</h4>
              <el-input v-model.number="personSettingsCache.LabelArea.audit_fontsize"
                type="number"
                class="setting-input" 
                min="1"
                step="1"
              ></el-input>
            </div>
          </div>
        </div>
        
        <div v-else-if="activeSettingTab === 'TrainArea'">
          <h3>模型训练</h3>
          <!-- 通知设置内容 -->
        </div>
        
        <div v-else-if="activeSettingTab === 'InferenceArea'">
          <h3>模型推理</h3>
          <!-- 通知设置内容 -->
        </div>
        
        <!-- 修正条件判断，原代码错误使用了 'labelArea'，应改为 'valArea' -->
        <div v-else-if="activeSettingTab === 'ValArea'">
          <h3>能力评估</h3>
          <!-- 通知设置内容 -->
        </div>
      </div>
    </div>
    
    <template #footer>
      <el-button @click="personalSettingsDialogVisible = false">取消</el-button>
      <el-button type="primary" @click="updatePersonalSettings()">保存</el-button>
    </template>
  </el-dialog>

  <el-dialog v-model="userManagerDialogVisible" title="用户管理" custom-class="user-manager-dialog" @closed="handleCloseUserManagerDialog">
    <div>
      <div class="register-button">
        <button @click="handleRegister">注册</button>
      </div>
      <el-table :data="userDataCache" style="width: 100%" height="calc(100vh - 180px)" border>
        <el-table-column label="序号" width="60" align="center">
          <template #default="{ $index }"> {{ $index + 1 }}</template>
        </el-table-column>
        <el-table-column prop="uid" label="uid" width="100" align="center" header-align="center" />
        <el-table-column prop="name" label="名称" min-width="40" align="left" header-align="center">
          <template #default="scope">
            <el-input v-if="editingUsers[scope.row.uid]" v-model="scope.row.name" size="small" />
            <span v-else>{{ scope.row.name }}</span>
          </template>       
        </el-table-column>
        <el-table-column prop="charactor" label="角色" min-width="40" align="center" header-align="center">
          <template #default="scope">
            <el-select v-if="editingUsers[scope.row.uid]" v-model="scope.row.charactor" size="small">
              <el-option v-for="item in ROLE_OPTIONS" :key="item.value" :label="item.label" :value="item.value"/>
            </el-select>
            <span v-else>
              {{ scope.row.charactor && scope.row.charactor >= 1 && scope.row.charactor <= ROLE_OPTIONS.length ? 
                ROLE_OPTIONS[scope.row.charactor-1].label : '未知角色' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="createtime" label="注册时间" min-width="40" align="center" header-align="center" />
        <el-table-column class="operation_column" label="操作" width="200" align="left" header-align="center">
          <template #default="scope">
            <div style="display: flex; gap: 40px; margin-top: 8px; margin-left: 15px;">
              <template v-if="!editingUsers[scope.row.uid]">
                <div class="operation-normal-button"
                  @click="handleEditUser(scope.row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStates, 'edit', scope.row.uid)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStates, 'edit', scope.row.uid)">
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStates[scope.row.uid]['edit'].color }"><ElIcons.Edit /></el-icon>
                </div>
                <div class="operation-delete-button"
                  @click="showDeleteConfirm(scope.row)"
                  @mouseenter="MouseEvent.onEnterRowButton(rowButtonStates, 'delete', scope.row.uid)"
                  @mouseleave="MouseEvent.onLeaveRowButton(rowButtonStates, 'delete', scope.row.uid)">
                  <el-icon :style="{ fontSize: '24px', color: rowButtonStates[scope.row.uid]['delete'].color }"><ElIcons.Delete /></el-icon>
                </div>
              </template>
              <template v-else>
                <div class="user-manager-buttons">
                  <el-button type="primary" plain class="user-manager-button" @click="handleUpdateUser(scope.row)">保存</el-button>
                  <el-button type="info" plain class="user-manager-button" @click="editingUsers[scope.row.uid] = false">取消</el-button>
                </div>
              </template>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>
    
    <!-- 注册弹窗 -->
    <div class="register-dialog" v-if="showRegisterDialog">
      <div class="dialog-content">
        <div class="dialog-header">
          <span>注册</span>
          <span class="close-button" @click="closeRegisterDialog">×</span>
        </div>
        
        <div class="dialog-body">
          <!-- 用户ID输入框 -->
          <div class="input-group">
            <div class="input-icon">
              <img src="/pic/register/ID.png" alt="ID">
            </div>
            <input type="text" v-model="registerForm.username" placeholder="请输入ID">
          </div>
          
          <!-- 密码输入框 -->
          <div class="input-group">
            <div class="input-icon">
              <img src="/pic/register/密码.png" alt="密码">
            </div>
            <input type="password" v-model="registerForm.password" placeholder="请输入密码">
          </div>
          
          <!-- 确认密码输入框 -->
          <div class="input-group">
            <div class="input-icon">
              <img src="/pic/register/密码.png" alt="确认密码">
            </div>
            <input type="password" v-model="registerForm.confirmPassword" placeholder="请确认密码">
          </div>
          
          <!-- 角色偏好下拉框 -->
          <div class="input-group">
            <el-select v-model="registerForm.role" placeholder="请选择角色">
              <el-option
                v-for="item in ROLE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </div>
          
          <!-- 错误提示 -->
          <div class="error-message" v-if="registerErrorMessage">
            {{ registerErrorMessage }}
          </div>
          
          <!-- 按钮组 -->
          <div class="button-group">
            <button class="cancel-button" @click="closeRegisterDialog">取消</button>
            <button class="register-submit-button" @click="submitRegister">注册</button>
          </div>
        </div>
      </div>
    </div>
  </el-dialog>

</template>

<style scoped>
.main-container {
  width: 100%;
  height: 100vh;
  position: relative;
  background-color: #f0f2f5;
  overflow: hidden;
}

.main-interface {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.top-bar {
  height: auto;
  background-color: transparent;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  color: white;
  position: absolute;
  top: 25%;
  left: 19%;
  width: 60%;
  z-index: 10;
}

.logo-container {
  display: flex;
  align-items: center;
  gap: 3%;
  width: 50%;
  margin-left: 3%;
}

.logo-img {
  width: 80px;
  height: 80px;
}

.system-name {
  font-size: 40px;
  font-weight: bold;
  
}

.right-buttons {
  display: flex;
  align-items: center;
}

.button {
  margin-left: 15px;
  cursor: pointer;
}

.main-content {
  flex: 1;
  position: relative;
}

.background-image {
  width: 100%;
  height: 100%;
  position: relative;
}

.bg-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.main-buttons {
  position: absolute;
  top: 57%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  justify-content: center;

}

.main-button {
  cursor: pointer;
  transition: transform 0.2s ease;
}

/* 大屏幕（≥1200px） */
@media (min-width: 1850px) {
  .main-button {
    transform: scale(1.2);
  }
  .main-buttons {
    gap: 6%;
  }
}


@media (min-width: 1600px) and (max-width: 1849px) {
  .main-button {
    transform: scale(1);
  }
  .main-buttons {
    gap: 2%;
  }
}


@media (min-width: 1300px) and (max-width: 1599px) {
  .main-button {
    transform: scale(1);
  }
  .main-buttons { 
    gap: 0%;
  }
} 

@media (max-width: 1299px) {
  .main-button {
    transform: scale(0.8);
  }
  .main-buttons {
    gap: 0px;
  }
} 

.quick-task-button {
  position: absolute;
  bottom: 23%;
  right: 20%;
}

.quick-task-button button {
  background-color: #4a6baf;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 4px;
  cursor: pointer;
}

/* 登录弹窗样式 */
.login-dialog {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.dialog-content {
  background-color: white;
  width: 400px;
  border-radius: 8px;
  overflow: hidden;
}

.dialog-header {
  background-color: #4a6baf;
  color: white;
  padding: 15px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.close-button {
  cursor: pointer;
  font-size: 20px;
}

.dialog-body {
  padding: 20px;
}

.input-group {
  display: flex;
  align-items: center;
  border: 1px solid #ddd;
  border-radius: 4px;
  margin-bottom: 15px;
  overflow: hidden;
}

.input-icon {
  padding: 10px;
  background-color: #f5f5f5;
  display: flex;
  align-items: center;
  justify-content: center;
}

.input-icon img {
  width: 20px;
  height: 20px;
}

input[type="text"],
input[type="password"] {
  flex: 1;
  padding: 10px;
  border: none;
  outline: none;
}

.error-message {
  color: red;
  margin-bottom: 15px;
  font-size: 14px;
}

.remember-password {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
}

.submit-register-button button {
  background-color: transparent;
  border: 1px solid #4a6baf;
  color: #4a6baf;
  padding: 5px 15px;
  border-radius: 4px;
  cursor: pointer;
  margin-right: auto; /* 添加此属性使按钮靠左对齐 */
}

.login-button-container button {
  width: 100%;
  background-color: #4a6baf;
  color: white;
  border: none;
  padding: 10px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

/* 注册弹窗样式 */
.register-dialog {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.role-select {
  width: 100%;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  outline: none;
  background-color: white;
}

.professional-user {
  display: flex;
  align-items: center;
  margin-bottom: 15px;
}

.professional-user label {
  margin-left: 8px;
}

.button-group {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.cancel-button {
  flex: 1;
  background-color: #f5f5f5;
  color: #333;
  border: 1px solid #ddd;
  padding: 10px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

.register-submit-button {
  flex: 1;
  background-color: #4a6baf;
  color: white;
  border: none;
  padding: 10px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}
.data-annotation-button {
  position: relative;
}

.main-buttons span {
  position: absolute;
  bottom: 27%;
  left: 0;
  right: 0;
  text-align: center;
  color: white;
  font-size: 18px;
  font-family: "Microsoft YaHei", sans-serif;
  /* text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5); */
  font-weight: bold;
}

.settings-container {
  display: flex;
  height: 60vh;
}
.settings-sidebar {
  width: 200px;
  border-right: 1px solid #eee;
  padding-right: 10px;
  /* background-color: #cfd2d4; */
}
.settings-tab {
  padding: 12px 15px;
  cursor: pointer;
  border-radius: 4px;
  margin-bottom: 5px;
}
.settings-tab:hover {
  background-color: #f5f5f5;
}
.settings-tab.active {
  background-color: #e6f7ff;
  color: #1890ff;
  font-weight: 500;
}
.settings-content {
  flex: 1;
  padding: 0 20px;
  overflow-y: auto;
  text-align: left;
}
.setting-row {
  display: flex;
  align-items: center;
  margin-bottom: 2px;
  margin-top: 10px;
  padding: 0; /* 确保内边距也为0 */
}
.setting-row h4 {
  margin: 0 20px 0 0; /* 只保留右间距 */
  min-width: 60px;
  line-height: 1.5;
}
.setting-row span {
  line-height: 1.5;
  margin: 0; /* 确保span元素没有额外间距 */
}
.setting-input {
  width: 120px;
  height: 28px;
  line-height: 28px;
}
.setting-select {
  width: 120px;
  height: 28px !important;
  line-height: 28px;
}

.user-manager-dialog {
  width: 50%;
  min-width: 700px;
  max-height: 70vh;
  overflow: auto;
}

.register-button {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 20px;
}

.register-button button {
  padding: 6px 12px;
  font-size: 14px;
  border-radius: 4px;
  background-color: #409eff;
  color: white;
  border: none;
  cursor: pointer;
}

.register-button button:hover {
  background-color: #66b1ff;
}

.register-button .el-button {
  cursor: pointer;
}

.user-manager-buttons {
  display: flex;
  align-items: center;
  gap: 8px;
}

.user-manager-button {
  margin: 0;
}

</style>
