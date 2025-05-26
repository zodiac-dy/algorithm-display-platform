<script setup>
import { useRouter } from 'vue-router'
import { Plus } from '@element-plus/icons-vue'

const handleButton = async() => {
  console.log(1111111111111111)
  await new Promise(resolve => setTimeout(resolve, 10000)) // 添加10秒延迟
}

function handleSubmit(next) {
     
    console.log('点击按钮')
    //模拟异步请求    
    handleButton().then(() => {
    next()
  })
}

</script>

<template>
  <router-view></router-view>  <!-- 添加这行 -->
  <!-- <div class="mb-4">
    <el-button>Default</el-button>
    <el-button type="primary">Primary</el-button>
    <el-button type="success">Success</el-button>
    <el-button type="info">Info</el-button>
    <el-button type="warning">Warning</el-button>
    <el-button type="danger">Danger</el-button> -->
    <!-- <el-button class=“test-button” type="primary" v-bLoading="(next) => handleSubmit(next)">点击按钮</el-button> -->
  <!-- </div> -->
</template>

<style scoped>
.test-button {

}
</style>
