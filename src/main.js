import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

const app = createApp(App);

// 全域錯誤捕捉，防止局部報錯導致全畫面崩潰（黑屏/白屏）
app.config.errorHandler = (err, instance, info) => {
  console.error("Vue Global Error:", err, info);
};

app.mount('#app');