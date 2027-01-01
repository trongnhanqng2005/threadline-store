import { fireEvent, render, screen } from '@testing-library/react-native';
import { ProductCard } from '../catalog-ui';

jest.mock('../../../lib/api-config', () => ({
  resolveMediaUrl: (path: string) => `https://store.example${path}`,
}));

const product = {
  id: '101',
  category_id: 1,
  name: 'Áo sơ mi Oxford',
  slug: 'ao-so-mi-oxford',
  status: 'active',
  primary_image_url: '/uploads/oxford.webp',
  price_min: '490000.00',
  price_max: '520000.00',
};

describe('ProductCard', () => {
  it('announces the product and price and responds to a press', async () => {
    const onPress = jest.fn();
    await render(<ProductCard product={product} onPress={onPress} />);

    expect(screen.getByRole('button', { name: 'Xem Áo sơ mi Oxford, 490.000 ₫' })).toBeTruthy();
    expect(screen.getByText('490.000 ₫ – 520.000 ₫')).toBeTruthy();
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('shows a clear image fallback when the API has no product image', async () => {
    await render(<ProductCard product={{ ...product, primary_image_url: null }} onPress={() => undefined} />);
    expect(screen.getByLabelText('Chưa có ảnh Áo sơ mi Oxford')).toBeTruthy();
  });
});
