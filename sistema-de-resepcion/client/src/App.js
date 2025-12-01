// App.jsx
import React, { Suspense } from 'react';
import { Box } from '@mui/material';
import './style.css';

const Menu  = React.lazy(() => import('./dasboard/pages/Menu'));

function App() {
  return (
   
      <Suspense fallback={<p className='flex justify-center items-center text-bold'>Cargando interfaz...</p>}>
        <Menu  />
      </Suspense>
    
  );
}

export default App;
