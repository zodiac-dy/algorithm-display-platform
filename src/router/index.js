import { createRouter, createWebHistory } from 'vue-router'
import DataManagement from '../views/DataManagement.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/training',
      name: 'training',
      component: () => import('../views/training/Training.vue')
    },
    {
      path: '/',
      name: 'home',
      component: () => import('../views/Home.vue'),
      props: (route) => ({ isRelogin: route.query.relogin === 'true' })
    },
    {
      path: '/data-management',
      name: 'dataManagement',
      component: DataManagement
    },
    {
      path: '/model-training',
      name: 'modelTraining',
      component: () => import('../views/training/ModelTraining.vue')
    },
    {
      path: '/data-annotation',
      name: 'dataAnnotation',
      component: () => import('../views/DataAnnotation.vue')
    },
    {
      path: '/start-annotation',
      name: 'startAnnotation',
      component: () => import('../views/StartAnnotation.vue')
    },
    {
      path: '/inference-demo',
      name: 'inferenceDemo',
      component: () => import('../views/training/inferenceDemo.vue')
    },
    {
      path: '/start-inference',
      name: 'startInference',
      component: () => import('../views/training/StartInference.vue')
    },
    {
      path: '/ability-access',
      name: 'abilityAccess',
      component: () => import('../views/abilityAccess/AbilityAccess.vue')
    },
    {
      path: '/start-pictures-inference',
      name: 'startPicturesInference',
      component: () => import('../views/training/StartPicturesInference.vue')
    },
    {
      path: '/start-access',
      name:'startAccess',
      component: () => import('../views/abilityAccess/StartAccess.vue')
    },
    {
      path: '/start-live-video-inference',
      name:'startLiveVideoInference',
      component: () => import('../views/training/StartLiveVideoInference.vue')
    },
    {
      path: '/app',
      name:'app',
      component: () => import('../App.vue')
    }
  ]
})

// 全局路由守卫：控制/training路径访问权限
router.beforeEach((to, from, next) => {
  // 目标路径是/training且来源不是/model-training时重定向
  // 调试日志：记录完整的from对象信息
  console.log('路由守卫触发，当前导航来源:', from)
  
  // 仅当目标路径是/training且来源不是/model-training时重定向
  if (to.path === '/training' && from.path!== '/model-training' && from.path!== '/') {
    next('/model-training')
    return // Prevent multiple next() calls
  }
  

  
  if ((to.path === '/start-pictures-inference' 
    || to.path === '/start-inference' 
    || to.path === '/start-live-video-inference') 
    && from.path !== '/inference-demo' 
    && from.path !== '/') {
    next('/inference-demo')
    return
  } 
  if (to.path === '/start-access' && from.path !== '/ability-access' && from.path !== '/') {
    next('/ability-access')
    return
  } 

  next()
  // if (to.path === '/data-annotation' && (from.path!== '/start-annotation' || from.path!== '/home')) {
  //   next('/start-annotation')
  // }
})

export default router