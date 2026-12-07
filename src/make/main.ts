import '../styles/base.css'
import { createApp } from 'vue'
import Adventure from '../adventure/Adventure.vue'
import { decodeDesign } from './design'
import MathsMaker from './MathsMaker.vue'

const maker = new URLSearchParams(window.location.search).has('maker') || decodeDesign(window.location.hash)
document.title = maker ? 'Maths Toybox · Make a maths game' : 'The History of the World in 80 Numbers'
createApp(maker ? MathsMaker : Adventure).mount('#app')
