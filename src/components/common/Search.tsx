import { IconButton, InputAdornment, TextField } from '@mui/material';
import type { TextFieldProps } from '@mui/material';
import IconifyIcon from 'components/base/IconifyIcon';

const Search = ({ 'aria-label': label, submitLabel, ...props }: TextFieldProps & { 'aria-label': string; submitLabel?: string }) => (
  <TextField
    InputProps={{
      startAdornment: (
        <InputAdornment position="start">
          {submitLabel ? (
            <IconButton type="submit" edge="start" size="small" aria-label={submitLabel} color="primary">
              <IconifyIcon icon="gravity-ui:magnifier" fontSize={22} />
            </IconButton>
          ) : <IconifyIcon icon="gravity-ui:magnifier" sx={{ color: 'primary.main', fontSize: 22 }} />}
        </InputAdornment>
      ),
    }}
    inputProps={{ 'aria-label': label }}
    type="search"
    variant="filled"
    size={submitLabel ? 'medium' : 'small'}
    placeholder="Cari…"
    hiddenLabel
    sx={submitLabel ? { minWidth: 0 } : { minWidth: 0, '& .MuiFilledInput-root': { pl: 1.75, minHeight: 40 } }}
    fullWidth
    {...props}
  />
);

export default Search;
