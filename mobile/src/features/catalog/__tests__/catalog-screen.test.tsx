import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { getCategories, getColors, getProducts, getSizes } from '../../../api/customer-api';
import CatalogScreen from '../../../../app/(tabs)/catalog';

let mockRouteParams: { category_id?: string } = {};
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: mockSetParams }),
  useLocalSearchParams: () => mockRouteParams,
}));

jest.mock('lucide-react-native', () => ({
  Search: () => null,
  SlidersHorizontal: () => null,
  X: () => null,
}));

jest.mock('../../../api/customer-api', () => ({
  getCategories: jest.fn(),
  getColors: jest.fn(),
  getProducts: jest.fn(),
  getSizes: jest.fn(),
}));

const product = {
  id: '101',
  category_id: 1,
  name: 'Áo sơ mi Oxford',
  slug: 'ao-so-mi-oxford',
  status: 'active',
  primary_image_url: null,
  price_min: '490000.00',
  price_max: '490000.00',
};

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><CatalogScreen /></QueryClientProvider>).then((view) => ({ view, client }));
}

describe('CatalogScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteParams = {};
    jest.mocked(getCategories).mockResolvedValue([
      { id: 1, parent_id: null, name: 'Áo', slug: 'ao', sort_order: 1 },
      { id: 2, parent_id: null, name: 'Quần', slug: 'quan', sort_order: 2 },
    ]);
    jest.mocked(getColors).mockResolvedValue([{ id: 4, name: 'Đen', hex_code: '#171815' }]);
    jest.mocked(getSizes).mockResolvedValue([{ id: 2, name: 'M', sort_order: 2 }]);
    jest.mocked(getProducts).mockResolvedValue({ data: [product], pagination: { page: 1, limit: 20, total: 1, total_pages: 1 } });
  });

  it('loads real catalog results and lets a customer filter by color', async () => {
    const { view, client } = await setup();
    try {
      expect(await screen.findByText('Áo sơ mi Oxford')).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: 'Mở bộ lọc' }));
      fireEvent.press(await screen.findByRole('button', { name: 'Màu Đen' }));

      await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ color_id: 4 })));
    } finally {
      view.unmount();
      await client.cancelQueries();
      client.clear();
    }
  });

  it('requests the next page and resets to page one when sort changes', async () => {
    jest.mocked(getProducts).mockResolvedValue({
      data: [product],
      pagination: { page: 1, limit: 20, total: 41, total_pages: 3 },
    });
    const { view, client } = await setup();
    try {
      expect(await screen.findByText('Trang 1 / 3')).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: 'Trang sau' }));
      await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 20 })));

      fireEvent.press(screen.getByRole('button', { name: 'Tên A–Z' }));
      await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sort_by: 'name', sort_order: 'asc' })));
    } finally {
      view.unmount();
      await client.cancelQueries();
      client.clear();
    }
  });

  it('follows category route parameters when the mounted tab receives a new deep link', async () => {
    mockRouteParams = { category_id: '1' };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = await render(<QueryClientProvider client={client}><CatalogScreen /></QueryClientProvider>);
    try {
      await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ category_id: 1, page: 1 })));
      mockRouteParams = { category_id: '2' };
      await act(async () => {
        view.rerender(<QueryClientProvider client={client}><CatalogScreen /></QueryClientProvider>);
      });
      await waitFor(() => expect(getProducts).toHaveBeenLastCalledWith(expect.objectContaining({ category_id: 2, page: 1 })));
    } finally {
      view.unmount();
      await client.cancelQueries();
      client.clear();
    }
  });
});
