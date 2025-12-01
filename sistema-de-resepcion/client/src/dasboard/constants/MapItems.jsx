import { Suspense, useState } from 'react';
import { Tabs, Tab, CircularProgress } from '@mui/material';
import tabConfig from './ItemsMenu';

function TabPanel({ children, value, index }) {
  return (
    <div hidden={value !== index}>
      {value === index && <div sx={{ p: 2 }}>{children}</div>}
    </div>
  );
}

const MapItems = () => {
  const [selectedTab, setSelectedTab] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleTabChange = (event, newValue) => {
    setSelectedTab(newValue);
    setRefreshKey(prev => prev + 1);
  };

  const SelectedComponent = tabConfig[selectedTab].component;

  return (
    <div className="bg-white shadow-md rounded-md">
  <Tabs
    value={selectedTab}
    onChange={handleTabChange}
    variant="scrollable"
    scrollButtons="auto"
    className="border-b"
  >
    {tabConfig.map((tab, index) => (
      <Tab
        key={tab.id}
        label={tab.label}
        icon={tab.icon}
        iconPosition="start"
        sx={{ fontWeight: 'bold', textTransform: 'none' }}
      />
    ))}
  </Tabs>

  <div className="p-4 bg-[#fafafa] rounded-b-md">
    <TabPanel value={selectedTab} index={selectedTab}>
      <Suspense fallback={<CircularProgress color="secondary" />}>
        <SelectedComponent key={refreshKey} />
      </Suspense>
    </TabPanel>
  </div>
</div>

  );
};

export default MapItems;
