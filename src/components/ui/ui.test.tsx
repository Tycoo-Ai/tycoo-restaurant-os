import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import {
  Button,
  Input,
  Card,
  Chip,
  BottomSheet,
  Toast,
  Skeleton,
  EmptyState,
  ErrorState,
  StatusBadge,
  QuantityStepper,
  StickyCartBar,
  DietMark,
  SoldOutOverlay,
} from "./index";

describe("Tycoo UI Design System", () => {
  it("renders Button states (loading, disabled)", () => {
    const onClick = vi.fn();
    render(
      <>
        <Button onClick={onClick}>Order</Button>
        <Button loading>Saving</Button>
        <Button disabled>Disabled</Button>
      </>
    );
    fireEvent.click(screen.getByText("Order"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Saving").closest("button")).toHaveAttribute(
      "aria-busy",
      "true"
    );
    expect(screen.getByText("Disabled").closest("button")).toBeDisabled();
  });

  it("renders Input with label and error message", () => {
    render(<Input label="Counter Code" error="Invalid code" />);
    expect(screen.getByLabelText("Counter Code")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid code");
  });

  it("renders DietMark for VEG, EGG (with Egg tag), and NON_VEG", () => {
    render(
      <>
        <DietMark type="VEG" />
        <DietMark type="EGG" />
        <DietMark type="NON_VEG" />
      </>
    );
    expect(screen.getByLabelText("Veg")).toBeInTheDocument();
    expect(screen.getByLabelText("Egg")).toBeInTheDocument();
    expect(screen.getByText("Egg")).toBeInTheDocument();
    expect(screen.getByLabelText("Non-Veg")).toBeInTheDocument();
  });

  it("renders StickyCartBar with GST extra note and triggers onViewCart", () => {
    const onViewCart = vi.fn();
    render(
      <StickyCartBar
        itemCount={2}
        subtotalPaise={24000}
        gstExclusive
        onViewCart={onViewCart}
      />
    );
    expect(screen.getByText("2 items")).toBeInTheDocument();
    expect(screen.getByText("₹240")).toBeInTheDocument();
    expect(screen.getByText("GST extra")).toBeInTheDocument();
    fireEvent.click(screen.getByText("View Cart"));
    expect(onViewCart).toHaveBeenCalledTimes(1);
  });

  it("renders QuantityStepper and respects min/max bounds", () => {
    const onChange = vi.fn();
    render(
      <QuantityStepper quantity={1} min={0} max={5} onChange={onChange} />
    );
    fireEvent.click(screen.getByLabelText("Increase quantity"));
    expect(onChange).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByLabelText("Decrease quantity"));
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it("renders SoldOutOverlay badge when soldOut is true", () => {
    render(
      <SoldOutOverlay soldOut label="Sold Out">
        <Card>Dosa</Card>
      </SoldOutOverlay>
    );
    expect(screen.getByText("Sold Out")).toBeInTheDocument();
  });

  it("renders BottomSheet, Chip, Toast, Skeleton, EmptyState, ErrorState, StatusBadge", () => {
    const onClose = vi.fn();
    render(
      <>
        <Chip selected>Tiffin</Chip>
        <StatusBadge label="READY" emphasis="highlight" />
        <Toast variant="error" message="Error toast" />
        <Skeleton className="h-4 w-10" />
        <EmptyState title="Empty" />
        <ErrorState title="Failed" message="Try again" />
        <BottomSheet open onClose={onClose} title="Sheet">
          Content
        </BottomSheet>
      </>
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
