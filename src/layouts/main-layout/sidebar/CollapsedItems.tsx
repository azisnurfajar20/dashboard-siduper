import { Collapse, List, useMediaQuery } from '@mui/material';
import type { MenuItem } from 'routes/sitemap';
import NavItem from './NavItem';

interface CollapsedItemsProps {
  items: MenuItem[];
  activeId?: number;
  open: boolean;
  compact: boolean;
  onNavigate?: () => void;
}

const CollapsedItems = ({ items, activeId, open, compact, onNavigate }: CollapsedItemsProps) => {
  const activeIndex = items.findIndex(item => item.id === activeId);
  const duration = useMediaQuery('(prefers-reduced-motion: reduce)') ? 0 : 170;
  const renderList = (entries: MenuItem[]) => (
    <List disablePadding>
      {entries.map(item => <NavItem key={item.id} item={item} active={item.id === activeId}
        compact={compact} onNavigate={onNavigate} />)}
    </List>
  );
  if (activeIndex === -1) {
    return <Collapse in={open} timeout={duration} unmountOnExit>{renderList(items)}</Collapse>;
  }
  return <>
    {activeIndex > 0 && <Collapse in={open} timeout={duration} unmountOnExit>{renderList(items.slice(0, activeIndex))}</Collapse>}
    {renderList([items[activeIndex]])}
    {activeIndex + 1 < items.length && (
      <Collapse in={open} timeout={duration} unmountOnExit>{renderList(items.slice(activeIndex + 1))}</Collapse>
    )}
  </>;
};

export default CollapsedItems;
