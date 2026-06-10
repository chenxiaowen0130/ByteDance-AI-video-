import type { Meta, StoryObj } from '@storybook/react';
import { Skeleton, SkeletonCard, SkeletonAssetGrid } from './skeleton';

const meta = {
  title: 'UI/Skeleton',
  component: Skeleton,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TextLines: Story = {
  args: { lines: 4 },
};

export const Card: Story = {
  render: () => <SkeletonCard />,
};

export const AssetGrid: Story = {
  render: () => <SkeletonAssetGrid count={6} />,
};
