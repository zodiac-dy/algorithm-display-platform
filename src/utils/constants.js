// 通用常量定义
export const TASK_STATUS = {
  NOT_START: 0,
  DOING: 1,
  DONE: 2
};

export const TASK_STATUS_IMAGE_MAP = {
  [TASK_STATUS.NOT_START]: { img: '/pic/dataAnnotation/未执行.png', text: '未执行', button_type: "info" },
  [TASK_STATUS.DOING]: { img: '/pic/dataAnnotation/执行中.png', text: '执行中', button_type: "primary" }, 
  [TASK_STATUS.DONE]: { img: '/pic/dataAnnotation/已执行.png', text: '已执行', button_type: "success" }
};

// 是否是测试环境
export const ENV_TEST_MODE = false

export const ERR_CODE = {
  SUCCESS: 1,
  AUTO_LIMIT: -1, // 权限不足
  PROCESS_TASK_NOT_MATCH: -10, // 进程和任务不匹配 
  NOT_LOGIN: -114514, // 未登录 
} 