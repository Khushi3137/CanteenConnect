import api from './api';

export const orderService = {
  getPickupSlots: async () => {
    const response = await api.get('/orders/pickup-slots');
    return response.data;
  },

  createOrder: async (orderData) => {
    const response = await api.post('/orders', orderData);
    return response.data;
  },

  getMyOrders: async () => {
    const response = await api.get('/orders/my-orders');
    return response.data;
  },

  getOrderById: async (id) => {
    const response = await api.get(`/orders/${id}`);
    return response.data;
  },

  cancelOrder: async (id, reason = '') => {
    const response = await api.put(`/orders/${id}/cancel`, { reason });
    return response.data;
  },
};
