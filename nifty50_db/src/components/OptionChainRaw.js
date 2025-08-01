import React, { useEffect, useState } from 'react';
import { fetchOptionChainData } from '../services/optionChainService';

export default function OptionChainRaw() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchOptionChainData()
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError('Failed to fetch data. Check console for details.');
        setLoading(false);
      });
  }, []);

  if (loading) return <div>Loading option chain data...</div>;
  if (error) return <div>{error}</div>;

  return (
    <pre style={{ whiteSpace: 'pre-wrap', maxHeight: '400px', overflowY: 'scroll', backgroundColor: '#f5f5f5', padding: '10px' }}>
      {JSON.stringify(data, null, 2)}
    </pre>
  );
}
