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
      component: () => import('../views/Home.vue')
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
  if (to.path === '/training' && from.path !== '/model-training') {
    next('/model-training')
  } else {
    next()
  }
})

export default router