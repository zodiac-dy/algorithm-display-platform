import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import router from './router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import { bLoading } from './utils/bLoading'
const app = createApp(App)
bLoading(app) //全局注册loading


app.use(router)
app.use(ElementPlus)
app.mount('#app')


