import { createRoot } from 'react-dom/client'
import { App } from './App'
import { readPreference } from './data'
import './styles.css'
import './workspace.css'
import './radar.css'
import './network.css'
import './atlas.css'
import './health.css'

document.documentElement.classList.toggle('dark', readPreference('theme') === 'dark')
createRoot(document.getElementById('root')!).render(<App />)
