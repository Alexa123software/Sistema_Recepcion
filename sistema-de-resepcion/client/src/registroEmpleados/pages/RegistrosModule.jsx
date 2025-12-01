import { useState, useEffect } from 'react';
import {
  Snackbar, Alert, IconButton
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import axios from 'axios';
import RegisterEmpleado from '../components/modals/RegisterEmpleados';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCarAlt, faClock, faFileCircleXmark, faFileExcel, faPeopleLine, faPlus, faUserClock } from '@fortawesome/free-solid-svg-icons';
import { DataGrid } from '@mui/x-data-grid';
import DeleteRegistros from '../components/modals/DeleteRegistros';
import {formatDateTimeRegister } from '../../util/utilis';
import { InformeExcel } from '../../util/InformeExcel';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';

const api = axios.create({ baseURL: 'http://localhost:5000' });

const RegistrosModule = () => {
  const [registros, setRegistros] = useState([]);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState(null);
  const [editId, setEditId] = useState(null);
  const [searchItem, setsearchItem] = useState('');

  const fetchRegistros = async () => {
    try {
      const res = await api.get('/registros');
      setRegistros(res.data);
    } catch (err) {
      showSnackbar('Error al cargar registros Alexa', 'error');
    }
  };

  useEffect(() => {
    fetchRegistros();
  }, []);

  const showSnackbar = (message, severity = 'success') => {
    setSnackbar({ open: true, message, severity });
  };

  const handleCloseSnackbar = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  
  const handleDelete = (id) => {
    setDeleteId(id);
    setConfirmOpen(true);
  };
  
  const confirmDelete = async () => {
    try {
      await api.delete(`/registros/${deleteId}`);
      showSnackbar('Registro eliminado exitosamente');
      setConfirmOpen(false);
      setDeleteId(null);
      fetchRegistros();
    } catch (err) {
      showSnackbar('Error al eliminar registro', 'error');
      setConfirmOpen(false);
    }
  };

  // CORRECCIÓN IMPORTANTE: Usar el valor real de hora_salida del registro
 /*  const handleEdit = (registro) => {
    setEditMode(true);
    setEditId(registro.id);
    setFormData({
      nombre: registro.nombre,
      apellido: registro.apellido,
      placa: registro.placa || '',
      hora_ingreso:registro.hora_ingreso,
      hora_salida:registro.hora_salida || null
    });
    setModalOpen(true);
  }; */

  // CORRECCIÓN en handleEdit
const handleEdit = (registro) => {
  setEditMode(true);
  setEditId(registro.id);
  setFormData({
    nombre: registro.nombre,
    placa: registro.placa || '',
    hora_ingreso: formatDateTimeRegister(registro.hora_ingreso),
    hora_salida: formatDateTimeRegister(registro.hora_salida)
  });
  setModalOpen(true);
};

  const handleCreate = () => {
    setEditMode(false);
    setFormData(null);
    setModalOpen(true);
  };

  const handleSubmit = async (values) => {
    try {
      let response;
      if (editMode) {
        response = await api.put(`/registros/${editId}`, values);
        showSnackbar('Registro actualizado');
      } else {
        response = await api.post('/registros', values);
        showSnackbar('Registro creado');
      }

      fetchRegistros();
      setModalOpen(false);
      return response;
    } catch (err) {
      if (err.response?.status === 400 && err.response.data?.error) {
        showSnackbar(err.response.data.error, 'warning');
      } else {
        showSnackbar('Error al guardar', 'error');
      }
      throw err; 
    }
  };

  const handleRegistrarSalida = async (registroId) => {
    try {
      await api.patch(`/registros/${registroId}/salida`);
      showSnackbar('Hora de salida registrada exitosamente');
      fetchRegistros();
    } catch (err) {
      showSnackbar('Error al registrar la hora de salida', 'error');
    }
  };

  const columns = [
    {
      field: 'nombre',
      headerName: 'Nombre',
      flex: 2,
      width: 150,
      headerAlign: 'center',
      align: 'center',
    },
    {
      field: 'placa',
      headerName: 'Placa',
      flex: 2,
      width: 120,
      headerAlign: 'center',
      align: 'center',
    },
    {
      field: 'hora_ingreso',
      headerName: 'Hora Ingreso',
      flex: 2.4,
   /*    renderCell: (params) =>
        params.value ? <span>{formatearHoraIngresoUTC(params.value)}</span> : null */
    },
    {
      field: 'hora_salida',
      headerName: 'Hora Salida',
      flex: 3,
      width: 120,
      headerAlign: 'center',
      align: 'center',
      /* renderCell: (params) =>
        params.value ? <span>{formatearHoraIngresoUTC(params.value)}</span> : null */
    },
    {
      field: 'acciones',
      headerName: 'Acciones',
      flex: 3,
      width: 300,
      headerAlign: 'center',
      align: 'center',
      sortable: false,
      renderCell: (params) => {
        const { hora_salida } = params.row;

        return (
          <div className="flex justify-center gap-2">
            <IconButton color="primary" onClick={() => handleEdit(params.row)}>
              <EditIcon />
            </IconButton>

            <IconButton color="error" onClick={() => handleDelete(params.row.id)}>
              <DeleteIcon />
            </IconButton>
            
            {hora_salida === null && (
              <button 
                className="bg-green-600 text-white px-2 py-1 rounded hover:bg-green-700 text-sm"
                onClick={() => handleRegistrarSalida(params.row.id)}
                title="Registrar salida"
              >
                Hora Salida
              </button>
            )}
          </div>
        );
      }
    }
  ];

  const [filtro, setFiltro] = useState('todos');

  const getRegistrosFiltrados = () => {
    let data = [];
    switch (filtro) {
      case 'vehiculos':
        data = registros.filter(r => r.placa);
        break;
      case 'ingreso':
        data = registros.filter(r => !!r.hora_ingreso);
        break;
      case 'pendienteSalida':
        data = registros.filter(r => r.hora_salida === null);
        break;
      case 'empleados':
        data = registros;
        break;
      default:
        data = registros;
    }

    if (searchItem.trim() !== '') {
      const lowerSearch = searchItem.toLowerCase();
      data = data.filter(r =>
        r.nombre?.toLowerCase().includes(lowerSearch) ||
        r.apellido?.toLowerCase().includes(lowerSearch) ||
        r.cedula?.toString().includes(lowerSearch)
      );

      if (data.length > 0) {
        const maxId = Math.max(...data.map(r => r.id));
        data = data.filter(r => r.id === maxId);
      }
    }

    return data;
  };

  const handleDownload = async () => {
    const result = await InformeExcel(registros, {
      titulo: 'Informe de ingreso y salida de empleados',
      nombreArchivo: 'informe-empleados',
      columnas: [
        { header: 'ID', key: 'id', width: 8 },
        { header: 'Nombre', key: 'nombre', width: 20 },
        { header: 'Apellido', key: 'apellido', width: 20 },
        { header: 'Placa', key: 'placa', width: 15 },
        { header: 'Hora Ingreso', key: 'hora_ingreso', tipo: 'fecha', width: 22 },
        { header: 'Hora Salida', key: 'hora_salida', tipo: 'fecha', width: 22 }
      ]
    });

    if (result?.error) {
      showSnackbar(result.error, 'info');
    } else {
      showSnackbar('Archivo descargado con éxito', 'success');
    }
  };

  return (
    <>
      <div className='shadow-lg p-4'>
        <h1 style={{ textAlign: 'center', marginBottom: 24, background: 'linear-gradient(to right, #b30059, #ff99cc)', WebkitBackgroundClip: 'text', color: 'transparent', fontWeight: 'bold', fontSize: '2.5rem' }}>
          Sistema de Registro ingreso de Empleados
        </h1>
        
        <div className='flex mb-2'>
          <div className='flex w-full'>
            <div className='flex w-[50%]'>
              <div className="relative w-full">
                <input
                  type="text"
                  placeholder="Buscar por nombre"
                  value={searchItem}
                  onChange={(e) => setsearchItem(e.target.value)}
                  className="flex w-full bg-slate-100 border border-gray-300 rounded-lg shadow-lg hover:scale-105 transition-transform pr-10 focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500"
                />
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="absolute right-3 top-1/3 transform -translate-y-1/2 text-green-400"
                />
              </div>
            </div>
          </div>
          
          <div className='w-full flex ml-auto justify-end items-end'>
            {registros.length > 0 && (
              <button
                onClick={handleDownload}
                className="bg-gradient-to-r from-[#3dee4b] to-[#bef2ce] text-white px-5 py-2 rounded-lg shadow-lg hover:scale-105 transition-transform flex items-center gap-2"
              >
                Descargar
                <FontAwesomeIcon icon={faFileExcel} className="text-whithe text-xl" />
              </button>
            )}
            
            <button
              onClick={handleCreate}
              className="ml-2 bg-gradient-to-r from-[#b30059] to-[#ff99cc] text-white px-5 py-2 rounded-lg shadow-lg hover:scale-105 transition-transform flex items-center"
            >
              <FontAwesomeIcon icon={faPlus} className='mr-2' />
              Nuevo Registro
            </button>
          </div>
        </div>

        {registros.length > 0 ? (
          <>
           <div className='w-full mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 bg-slate-200 p-4 rounded-md'>
              {/* Tarjeta 1 - Número empleados */}
              <div
                onClick={() => setFiltro('empleados')}
                className={`cursor-pointer shadow-lg p-3 ${filtro === 'empleados' ? 'bg-green-100' : 'bg-white'} rounded flex items-center justify-between hover:scale-105 transition-transform`}
              >
                <span className="text-gray-700 font-medium">Número empleados</span>
                <div className="flex items-center gap-x-2">
                  <FontAwesomeIcon icon={faPeopleLine} className="text-pink-500 text-xl" />
                  <div className='bg-green-400 flex justify-center items-center rounded-full h-8 min-w-[2rem] px-2'>
                    <span className='text-white text-sm'>{registros.length}</span>
                  </div>
                </div>
              </div>

              {/* Tarjeta 2 - Número vehículos */}
              <div
                onClick={() => setFiltro('vehiculos')}
                className={`cursor-pointer shadow-lg p-3 ${filtro === 'vehiculos' ? 'bg-green-100' : 'bg-white'} rounded flex items-center justify-between hover:scale-105 transition-transform`}
              >
                <span className="text-gray-700 font-medium">Número vehículos</span>
                <div className="flex items-center gap-x-2">
                  <FontAwesomeIcon icon={faCarAlt} className="text-pink-500 text-xl" />
                  <div className='bg-green-400 flex justify-center items-center rounded-full h-8 min-w-[2rem] px-2'>
                    <span className='text-white text-sm'>{registros.filter(r => r.placa).length}</span>
                  </div>
                </div>
              </div>

              {/* Tarjeta 3 - Hora ingreso */}
              <div
                onClick={() => setFiltro('ingreso')}
                className={`cursor-pointer shadow-lg p-3 ${filtro === 'ingreso' ? 'bg-green-100' : 'bg-white'} rounded flex items-center justify-between hover:scale-105 transition-transform`}
              >
                <span className="text-gray-700 font-medium">Hora ingreso</span>
                <div className="flex items-center gap-x-2">
                  <FontAwesomeIcon icon={faClock} className="text-pink-500 text-xl" />
                  <div className='bg-green-400 flex justify-center items-center rounded-full h-8 min-w-[2rem] px-2'>
                    <span className='text-white text-sm'>{registros.filter(r => !!r.hora_ingreso).length}</span>
                  </div>
                </div>
              </div>

              {/* Tarjeta 4 - Pendiente salida */}
              <div
                onClick={() => setFiltro('pendienteSalida')}
                className={`cursor-pointer shadow-lg p-3 ${filtro === 'pendienteSalida' ? 'bg-green-100' : 'bg-white'} rounded flex items-center justify-between hover:scale-105 transition-transform`}
              >
                <span className="text-gray-700 font-medium">Pendiente salida</span>
                <div className="flex items-center gap-x-2">
                  <FontAwesomeIcon icon={faUserClock} className="text-pink-500 text-xl" />
                  <div className='bg-green-400 flex justify-center items-center rounded-full h-8 min-w-[2rem] px-2'>
                    <span className='text-white text-sm'>{registros.filter(r => r.hora_salida === null).length}</span>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ height: 400, width: '100%' }}>
              <DataGrid
                rows={getRegistrosFiltrados()}
                columns={columns}
                pageSize={5}
                rowsPerPageOptions={[5, 10, 20]}
                disableSelectionOnClick
                sx={{
                  '& .MuiDataGrid-columnHeaders': {
                    backgroundColor: '#f1f5f9',
                    color: '#334155',
                    fontWeight: 'bold',
                    borderBottom: '2px solid #cbd5e1',
                  },
                  '& .MuiDataGrid-columnHeaderTitle': {
                    fontWeight: '600',
                    textAlign: 'center',
                    width: '100%',
                  },
                }}
              />
            </div>
          </>
        ) : (
          <div className='flex justify-center items-center bg-slate-100'>
            <div className='w-full p-2 mt-20 bg-slate-50 border rounded-md shadow-lg flex justify-center items-center gap-2'>
              <span className='font-bold text-red-600'>No hay data disponible</span>
              <FontAwesomeIcon icon={faFileCircleXmark} className="text-red-500 text-xl" />
            </div>
          </div>
        )}

        <RegisterEmpleado
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSubmit}
          initialData={formData}
          empleados={registros}
          editMode={editMode}
        />
        
        <DeleteRegistros
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={confirmDelete}
          title="Eliminar Registro"
          message="¿Estás seguro de que deseas eliminar este registro? Esta acción no se puede deshacer."
        />

        <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={handleCloseSnackbar}>
          <Alert severity={snackbar.severity} onClose={handleCloseSnackbar}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      </div>
    </>
  );
};

export default RegistrosModule;