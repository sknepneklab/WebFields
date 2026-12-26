/* This file is part of WebFields. One conserved field: Model B and Active Model B+. */

#pragma once

#include "model.hpp"

namespace webfields
{
  /** The density phi of one substance, which can move but not vanish:

        d phi / dt = -div J,   J = -grad mu + zeta (lap phi) grad phi + sqrt(2 D) noise,
        mu = A (phi^3 - phi) - lap phi + lambda |grad phi|^2.

      Without lambda and zeta this is Model B, the equation of Cahn and Hilliard with noise. With both it is Active Model B+
      of Tjhung, Nardini and Cates (Phys. Rev. X 8, 031080 (2018)), with K = 1. */
  class Scalar : public Model
  {
  public:
    static constexpr double SPACING = 1.6;
    /** The shortest wave that three points can carry when two fields are multiplied */
    static constexpr double FINEST = 2 * M_PI / (3 * SPACING);

    Scalar(int n, double cut, unsigned seed);

    void set(const std::string& name, double value) override;

    /** Everything mixed evenly, but for some roughness */
    void mixed(double mean, double rough);
    /** One, or two, round domains of the other phase in the middle. inside: the dilute phase (-1) or the dense one (1) */
    void domains(double first, double second, int inside);
    /** The dilute phase in one half and the dense one in the other */
    void halves();

    /** Put a round spot with this value somewhere. keep: take the same amount away everywhere, so that the mean stays. */
    void paint(double x, double y, double radius, double value, bool keep);
    /** Disturb the field at random */
    void shake(double rms) { noise(_fields[0], rms); }

    Array values(const std::string& name) override;
    Array vectors(const std::string& name, int every) override;
    Numbers numbers() override;
    Strengths strengths() override;
    std::vector<Spot> spots() override;

    /** The values of phi in two large phases next to each other: { dilute, dense } */
    static std::array<double, 2> phases(double lambda, double zeta);

  private:
    double _A = 0.25, _lambda = 0, _zeta = 0, _D = 0;
    std::array<double, 2> _phases;
    Array _kicks, _change;

    bool active() const { return _lambda != 0 || _zeta != 0; }
    double step() override;
    double most() const override { return 100; }
    /** phi and its Laplacian, and both components of its gradient */
    void derivatives(Points& points, Array& phi, Array& lap, Array& gx, Array& gy);
    /** Parts of the current that do not come from noise, on the points of the grid */
    void current(Points& points, Array& jx, Array& jy);
    void potential(Points& points, Array& mu, Array& none);
  };
}
