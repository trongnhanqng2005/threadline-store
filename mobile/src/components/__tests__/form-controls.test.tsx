import { fireEvent, render } from '@testing-library/react-native';
import { ActionButton } from '../ActionButton';
import { FormField } from '../FormField';

describe('native form controls', () => {
  it('shows accessible loading state and prevents repeated presses', async () => {
    const onPress = jest.fn();
    const view = await render(<ActionButton title="Lưu" onPress={onPress} loading />);

    const button = view.getByRole('button');
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('associates visible label and validation message with a field', async () => {
    const view = await render(<FormField label="Email" value="bad" onChangeText={() => undefined} error="Email không hợp lệ." />);

    expect(view.getByLabelText('Email')).toBeTruthy();
    expect(view.getByRole('alert')).toHaveTextContent('Email không hợp lệ.');
  });
});
