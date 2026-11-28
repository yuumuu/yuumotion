import { TableCell, TableHeader } from '@tiptap/extension-table';

const bgAttribute = {
  backgroundColor: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.getAttribute('data-bg') || element.style.backgroundColor || null,
    renderHTML: (attributes: Record<string, unknown>) => {
      const bg = attributes.backgroundColor as string | null | undefined;
      if (!bg) return {};
      return {
        'data-bg': bg,
        style: `background-color: ${bg};`
      };
    }
  }
};

export const CustomTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...bgAttribute
    };
  }
});

export const CustomTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...bgAttribute
    };
  }
});
