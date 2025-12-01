import React, { useEffect, useState } from 'react';
import { Modal, Box, TextField, Button } from '@mui/material';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import Autocomplete from '@mui/material/Autocomplete';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import * as moment from 'moment';
import DeleteRegistros from './DeleteRegistros';

const modalStyle = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: '90%',
  maxWidth: 600,
  bgcolor: 'background.paper',
  borderRadius: 2,
  boxShadow: 24,
  p: 2,
};

const RegisterEmpleado = ({ open, onClose, onSubmit, initialData = {}, empleados = [], editMode = false }) => {


  console.log(initialData, 'validando la data')
  const nombresUnicos = [...new Set(empleados.map(emp => emp.nombre).filter(Boolean))];
  const placasUnicas = [...new Set(empleados.map(emp => emp.placa).filter(Boolean))];

  // Estados para manejar los valores de los Autocomplete
  const [nombreInput, setNombreInput] = useState('');
  const [placaInput, setPlacaInput] = useState('');

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      nombre: initialData?.nombre || '',
      placa: initialData?.placa || '',
      hora_ingreso: initialData?.hora_ingreso || '',
      hora_salida: initialData?.hora_salida || '',
    },
    validationSchema: Yup.object({
      nombre: Yup.string().required('Nombre es obligatorio'),
      placa: Yup.string()
        .notRequired()
        .test(
          'placa-length',
          'La placa debe tener exactamente 6 caracteres',
          value => !value || value.length === 6
        ),

      hora_ingreso: Yup.string().required('Hora de ingreso es obligatoria'),
    }),
    onSubmit: async (values) => {
      const payload = {
        nombre: values.nombre,
        placa: values.placa === '' ? null : values.placa,
       hora_ingreso: moment(values.hora_ingreso).format('YYYY-MM-DDTHH:mm:ss'),
  hora_salida: values.hora_salida ? moment(values.hora_salida).format('YYYY-MM-DDTHH:mm:ss') : null,
};
      

      console.log('Payload a enviar:', payload); // Para debug

      try {
        await onSubmit(payload);
        formik.resetForm();
        onClose();
      } catch (error) {
        console.error('Error al actualizar:', error);
      }
    },
  });
  const mostrarHoraSalidaAMPM = formik.values.hora_salida
    ? moment(formik.values.hora_salida).format('hh:mm A')
    : '';

  // Si es nuevo registro, poner hora actual del PC
  useEffect(() => {
    if (!editMode && !formik.values.hora_ingreso) {
      const ahora = moment().format('YYYY-MM-DDTHH:mm');
      formik.setFieldValue('hora_ingreso', ahora);
    }
  }, [editMode, formik.values.hora_ingreso]);

  // Sincronizar los inputs de Autocomplete con formik
  useEffect(() => {
    setNombreInput(formik.values.nombre);
    setPlacaInput(formik.values.placa);
  }, [formik.values.nombre, formik.values.placa]);

  // Autocompleta placa al seleccionar nombre desde el dropdown
  const handleNombreChange = (event, newValue) => {
    if (newValue) {
      formik.setFieldValue('nombre', newValue);
      // Buscar y autocompletar la placa correspondiente
      const empleado = empleados.find(emp => emp.nombre === newValue);
      if (empleado && empleado.placa) {
        formik.setFieldValue('placa', empleado.placa);
        setPlacaInput(empleado.placa);
      }
    } else {
      formik.setFieldValue('nombre', '');
    }
  };

  const handlePlacaChange = (event, newValue) => {
    if (newValue) {
      formik.setFieldValue('placa', newValue);
      // Buscar y autocompletar el nombre correspondiente
      const empleado = empleados.find(emp => emp.placa === newValue);
      if (empleado && empleado.nombre) {
        formik.setFieldValue('nombre', empleado.nombre);
        setNombreInput(empleado.nombre);
      }
    } else {
      formik.setFieldValue('placa', '');
    }
  };

  const handleNombreInputChange = (event, newInputValue) => {
    setNombreInput(newInputValue);
    formik.setFieldValue('nombre', newInputValue);
  };

  const handlePlacaInputChange = (event, newInputValue) => {
    if (newInputValue.length <= 6) {
      setPlacaInput(newInputValue);
      formik.setFieldValue('placa', newInputValue);
    }
  };

  const handleClose = () => {
    formik.resetForm();
    setNombreInput('');
    setPlacaInput('');
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose}>
      <Box sx={modalStyle}>
        <h2 className="text-center font-bold text-2xl mb-4">
          {editMode ? 'Editar Registro Empleado' : 'Nuevo Registro Empleado'}
        </h2>
        <form onSubmit={formik.handleSubmit} className="grid grid-cols-2 gap-4">
          {/* Nombre */}
          <div className="col-span-2">
            <Autocomplete
              freeSolo
              options={nombresUnicos}
              value={formik.values.nombre}
              inputValue={nombreInput}
              onChange={handleNombreChange}
              onInputChange={handleNombreInputChange}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Nombre Completo"
                  fullWidth
                  error={formik.touched.nombre && Boolean(formik.errors.nombre)}
                  helperText={formik.touched.nombre && formik.errors.nombre}
                />
              )}
            />
          </div>

          {/* Placa */}
          <div>
            <Autocomplete
              freeSolo
              options={placasUnicas}
              value={formik.values.placa}
              inputValue={placaInput}
              onChange={handlePlacaChange}
              onInputChange={handlePlacaInputChange}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Placa"
                  fullWidth
                  inputProps={{ ...params.inputProps, maxLength: 6 }}
                  error={formik.touched.placa && Boolean(formik.errors.placa)}
                  helperText={formik.touched.placa && formik.errors.placa}
                />
              )}
            />
          </div>

          {/* Hora ingreso */}
          <div>
            <TextField
              fullWidth
              label="Hora de ingreso"
              type="datetime-local"
              name="hora_ingreso"
              InputLabelProps={{ shrink: true }}
              value={formik.values.hora_ingreso}
              onChange={formik.handleChange}
              error={formik.touched.hora_ingreso && Boolean(formik.errors.hora_ingreso)}
              helperText={formik.touched.hora_ingreso && formik.errors.hora_ingreso}
            />
            <span style={{ marginLeft: 8 }}>
              {formik.values.hora_ingreso
                ? moment(formik.values.hora_ingreso).format('hh:mm A')
                : ''}
            </span>

          </div>

          {/* Hora salida (solo en edición) */}
          {editMode && (
            <div>
              <TextField
                fullWidth
                label="Hora de salida"
                type="datetime-local"
                name="hora_salida"
                InputLabelProps={{ shrink: true }}
                value={formik.values.hora_salida || ''}
                onChange={formik.handleChange}
              />
              <span style={{ marginLeft: 8 }}>
                {formik.values.hora_salida
                  ? moment(formik.values.hora_salida).format('hh:mm A')
                  : ''}
              </span>

            </div>
          )}

          {/* Botones */}
          <div className="col-span-2 flex justify-center gap-4 mt-4">
            <Button type="submit" variant="contained" color="primary" className="flex items-center gap-2">
              {editMode ? 'Actualizar' : 'Guardar'} <FontAwesomeIcon icon={faCheck} />
            </Button>
            <Button variant="outlined" color="secondary" onClick={handleClose} className="flex items-center gap-2">
              Cancelar <FontAwesomeIcon icon={faXmark} />
            </Button>
          </div>
        </form>
      </Box>
    </Modal>
  );
};

export default RegisterEmpleado;