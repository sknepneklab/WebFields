/* This file is part of WebFields. What both kinds of models have in common. */

#pragma once

#include "random.hpp"
#include "waves.hpp"

#include <map>
#include <string>

namespace webfields
{
  using Numbers = std::map<std::string, double>;

  /** Something round that has a place: a domain with its area, or a defect with its charge and direction */
  struct Spot { double x, y, size, angle; };

  /** How strong the waves of each length are: wave numbers and mean strengths */
  struct Strengths { std::vector<double> k, s; };

  /** A field theory in a periodic box of n x n points. The box goes from 0 to the length in x and y. A channel is as long as
      the box, but it has a height of its own, and rows of points on both walls. */
  class Model
  {
  public:
    Model(int n, double spacing, double cut, unsigned seed);
    virtual ~Model() = default;

    /** Change a setting. Throws if there is none of this name or the value makes no sense. */
    virtual void set(const std::string& name, double value) = 0;
    /** Make steps until n are done or something goes wrong. Returns how many were made. */
    int run(int n);
    const std::string& message() const { return _message; }

    /** A quantity on the points of the picture, row by row from y = 0. The picture is finer than the grid if that is small. */
    virtual Array values(const std::string& name) = 0;
    /** Two components of a quantity on every so many-th point of the grid */
    virtual Array vectors(const std::string& name, int every) = 0;
    virtual Numbers numbers() = 0;
    virtual Strengths strengths() = 0;
    /** Domains or defects */
    virtual std::vector<Spot> spots() = 0;

    int side() const { return _points.side(); }
    /** Rows of points in the fields, and in the picture */
    virtual int rows() const { return side(); }
    virtual int tall() const { return fine(); }
    virtual double height() const { return length(); }
    int fine() const { return _fine.side(); }
    double length() const { return _waves.length; }
    double time() const { return _time; }
    long steps() const { return _steps; }
    void clock(double time, long steps) { _time = time;  _steps = steps; }

    const std::vector<Field>& fields() const { return _fields; }
    void fields(const std::vector<Field>& f) { _fields = f;  _message.clear(); }
    /** The fields on the points of the grid, one after the other. The model has two or, if there is only one, a second one that is zero. */
    virtual std::vector<Array> table();
    virtual void load(const std::vector<Array>& table);

  protected:
    /** Make one step. Returns how much time has passed, which is at most _dt. */
    virtual double step() = 0;
    /** The mean square of all fields, and the largest one that can be right */
    virtual double size() const;
    virtual double most() const = 0;
    /** Throws if this is not a table of so many numbers for each field. */
    void examine(const std::vector<Array>& table, int count) const;

    void noise(Field& f, double rms);
    Strengths shells(const std::vector<double>& power, double factor) const;
    /** Shortest distance along one axis in the periodic box */
    double wrap(double d) const { return d - length() * std::round(d / length()); }

    Waves _waves;
    Points _points, _fine;
    Random _random;
    std::vector<Field> _fields;
    Array _a, _b, _c, _d;                    // places to work
    double _dt = 0.1, _time = 0;
    long _steps = 0;
    std::string _message;
  };
}
