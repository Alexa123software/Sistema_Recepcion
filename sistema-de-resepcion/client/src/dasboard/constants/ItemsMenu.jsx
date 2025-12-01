// dashboard/constants/ItemsMenu.jsx
import { HowToReg, People, } from '@mui/icons-material';
import React from 'react';

const ItemsMenu = [
  {
    id: 1,
    label: 'Registros de Empleados',
    icon: <People />,
    component: React.lazy(() => import('../../registroEmpleados/pages/RegistrosModule')),
  },
  {
    id: 2,
    label: 'Gestión de Visitas',
   icon: <HowToReg />,
    component: React.lazy(() => import('../../gestionVisitas/pages/VisitasModule')),
  },
];

export default ItemsMenu;
