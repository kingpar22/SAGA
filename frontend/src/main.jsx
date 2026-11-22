import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import "./Styles/variables.css";
import "./Styles/global.css";
import "./Styles/buttons.css";
import "./Styles/forms.css";
import "./Styles/tables.css";
import "./Styles/modals.css";
import './index.css'

import App from './App.jsx'

import "@fortawesome/fontawesome-free/css/all.min.css";

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
