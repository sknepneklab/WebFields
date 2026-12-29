/* This file is part of WebFields. An active nematic in a thin film of fluid without edges. */

#pragma once

#include "rods.hpp"

namespace webfields
{
  /** The model of rods.hpp in a periodic box. Everything is calculated with waves in both directions. */
  class Nematic : public Rods
  {
  public:
    Nematic(int n, unsigned seed);

    void aligned(double angle, double rough) override;
    /** A defect +1/2 in the left half and -1/2 in the right one. head: where the head of the first one points */
    void pair(double distance, double head);
    void shake(double rms) override { for (Field& f : _fields) noise(f, rms); }

    Array values(const std::string& name) override;
    Array vectors(const std::string& name, int every) override;
    Numbers numbers() override;
    /** Energy of the flow */
    Strengths strengths() override;
    /** Defects: size is their charge. angle: the head of +1/2, or one of the three arms of -1/2 */
    std::vector<Spot> spots() override;

  private:
    Field _vorticity, _p1, _p2, _p3, _p4, _p5, _rest;

    double step() override;
    double place(int row) const override { return row * SPACING; }
    double across(double d) const override { return wrap(d); }
    /** Q, its gradient and H on the points of the grid, and the vorticity of the flow that follows */
    void flow();
    void velocity(Points& points, Array& u, Array& v);
  };
}
