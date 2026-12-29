/* This file is part of WebFields. An active nematic between two walls. */

#pragma once

#include "rods.hpp"

namespace webfields
{
  /** The model of rods.hpp in a channel: periodic along x, with walls at y = 0 and y = height. The fluid sticks to the walls.
      The rods there are held along the walls or across the channel, or are left free. Nothing pushes the fluid at the ends
      of the channel, so it may flow through it.

      Along the channel everything is made of waves. Across it there are rows of points, with a row on each wall, and
      derivatives are differences of second order. The flow has a stream function psi with u = d psi / dy, v = -d psi / dx.
      It minimises half of what friction and viscosity take, less the power of the forces, on the points as they are. So the
      energy balance also holds on the points, but for a small rest at the walls. */
  class Channel : public Rods
  {
  public:
    enum class Walls { free = -1, along = 0, across = 1 };

    /** finest: the largest distance between two rows */
    Channel(int n, double height, Walls walls, unsigned seed, double finest = 0.5 * SPACING);

    /** Only rods between free walls take any angle. Otherwise all are as they are at the walls. */
    void aligned(double angle, double rough) override;
    void shake(double rms) override;
    std::vector<Array> table() override;
    void load(const std::vector<Array>& table) override;

    int rows() const override { return _last + 1; }
    int tall() const override { return _last + 1; }
    double height() const override { return _height; }

    Array values(const std::string& name) override;
    /** On every so many-th column, and on rows with the same distance, as far as they fit between the walls */
    Array vectors(const std::string& name, int every) override;
    /** The first row of the arrows, and how many rows lie between them */
    std::array<int, 2> spread(int every) const;
    /** through: the mean flow along the channel */
    Numbers numbers() override;
    /** Energy of the flow in waves along the channel */
    Strengths strengths() override;
    std::vector<Spot> spots() override;

  private:
    /** The factors L D L^T of a symmetric matrix with two bands beside its diagonal, for every wave */
    template <typename T> struct Bands { std::vector<T> d, one, two; };

    double _height, _gap;
    Walls _walls;
    int _last, _count, _stride;              // the row on the upper wall, waves, and their places in a row (a few are empty)
    Array _k;
    RowFFT _row, _fineRow;
    Field _p1, _p2, _p3, _p4, _p5, _rest, _su, _sv, _se1, _se2, _sw;
    std::vector<double> _psiRe, _psiIm;
    Bands<double> _stokes;
    Bands<float> _relax;
    std::array<double, 2> _stokesOf{};
    std::array<double, 3> _relaxOf{};

    double step() override;
    double size() const override;
    double place(int row) const override { return row * _gap; }
    double across(double d) const override { return d; }
    bool inside(double y) const override { return y > 0 && y < _height; }
    /** Trapezoidal rule across the channel */
    double weight(int row) const { return row == 0 || row == _last ? 0.5 : 1; }
    bool held() const { return _walls != Walls::free; }
    /** Put the rods on the walls into their direction. */
    void hold(Array& q1, Array& q2) const;

    template <typename F> void make(RowFFT& fft, Array& a, Array& b, F waves) const;
    template <typename F> void split(Array& a, Array& b, F take);
    void make(Array& a, Array& b, const Field& f, const Field& g);
    void split(Array& a, Array& b, Field& f, Field& g);
    void slope(const Array& q, Array& out) const;

    void flow();
    void prepareStokes();
    void prepareRelax(double dt);
    void relax(Field& f) const;
  };
}
