import React, { useState } from 'react';
import { DataGrid } from '@mui/x-data-grid';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button } from '@mui/material';

const rows = [
  { id: 1, nombre: 'Juan', edad: 30 },
  { id: 2, nombre: 'María', edad: 25 },
  { id: 3, nombre: 'Pedro', edad: 40 },
];

const columns = [
  { field: 'id', headerName: 'ID', width: 90 },
  { field: 'nombre', headerName: 'Nombre', width: 150 },
  { field: 'edad', headerName: 'Edad', width: 110 },
];

const TablaConModal = () => {
  const [open, setOpen] = useState(false);
  const [filaSeleccionada, setFilaSeleccionada] = useState(null);

  const handleRowClick = (params) => {
    setFilaSeleccionada(params.row);
    setOpen(true);
  };

  return (
    <div style={{ height: 400, width: '100%' }}>
      <h2>Lista de Usuarios</h2>
      <DataGrid
        rows={rows}
        columns={columns}
        pageSize={5}
        onRowClick={handleRowClick}
      />

      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>Detalle del usuario</DialogTitle>
        <DialogContent>
          {filaSeleccionada && (
            <div>
              <p><strong>Nombre:</strong> {filaSeleccionada.nombre}</p>
              <p><strong>Edad:</strong> {filaSeleccionada.edad}</p>
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default TablaConModal;
