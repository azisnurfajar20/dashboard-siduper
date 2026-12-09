import { forwardRef, useState } from 'react';
import { TextField, InputAdornment, IconButton } from '@mui/material';
import type { TextFieldProps } from '@mui/material';
import IconifyIcon from 'components/base/IconifyIcon';

const PasswordTextField = forwardRef<HTMLDivElement, TextFieldProps>((props, ref) => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  return (
    <TextField
      ref={ref}
      {...props}
      type={isPasswordVisible ? 'text' : 'password'}
      InputProps={{
        endAdornment: <InputAdornment position="end">
          <IconButton type="button" disabled={props.disabled} aria-label={isPasswordVisible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            aria-pressed={isPasswordVisible} onMouseDown={event => event.preventDefault()}
            onClick={() => setIsPasswordVisible(visible => !visible)}>
            <IconifyIcon icon={isPasswordVisible ? 'material-symbols-light:visibility-outline-rounded' : 'material-symbols-light:visibility-off-outline-rounded'} />
          </IconButton>
        </InputAdornment>,
      }}
    />
  );
});

export default PasswordTextField;
