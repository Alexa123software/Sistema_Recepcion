
import MapItems from '../constants/MapItems'
import logo from '../constants/logo.png';

const Menu = () => {
  return (
    <div className=' m-2 shadow-lg mb-2'>
      <div  className='bg-gradient-to-r from-[#2e2aa0] to-[#5a7ef4]  rounded-sm p-1 flex justify-center items-center'>
          <img src={logo} alt="Logo" />
      </div>
  <MapItems />
  </div>
  )
}

export default Menu