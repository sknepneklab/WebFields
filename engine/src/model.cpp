/* This file is part of WebFields. What both kinds of models have in common. */

#include "model.hpp"

namespace webfields
{
  Model::Model(int n, double spacing, double cut, unsigned seed)
    : _waves(n * spacing, cut), _points(n, _waves), _fine(n <= 128 ? 2 * n : n, _waves), _random(seed) {}

  int Model::run(int n)
  {
    _message.clear();
    for (int i = 0; i < n; i++)
    {
      _time += step();
      _steps++;
      if (i % 10 && i + 1 < n) continue;
      if (size() < most()) continue;
      _message = "The numbers have grown without limit. Go back or start again, with shorter time steps or weaker activity or noise.";
      return i;
    }
    return n;
  }

  double Model::size() const
  {
    double sum = 0;
    for (const Field& f : _fields) sum += f.variance() + static_cast<double>(f.mean) * f.mean;
    return sum;
  }

  std::vector<Array> Model::table()
  {
    std::vector<Array> out(2);
    static const Field none;
    if (_fields.size() > 1) _points.make(out[0], out[1], _fields[0], _fields[1]);
    else
    {
      const Field& f = _fields[0];
      _points.make(out[0], out[1], f.mean, 0.0f, [&](std::size_t p) { return Two{f.re[p], f.im[p], 0, 0}; });
    }
    out.resize(_fields.size());
    return out;
  }

  void Model::examine(const std::vector<Array>& table, int count) const
  {
    if (table.size() != _fields.size()) throw std::invalid_argument("The wrong number of fields for this model.");
    for (const Array& a : table)
    {
      if (static_cast<int>(a.size()) != count) throw std::invalid_argument("A field has the wrong number of points.");
      for (float x : a) if (!std::isfinite(x)) throw std::invalid_argument("A field has a value that is not a number.");
    }
  }

  void Model::load(const std::vector<Array>& table)
  {
    examine(table, _points.count());
    _a = table[0];
    _b = table.size() > 1 ? table[1] : _points.array();
    Field none(_waves);
    _points.split(_a, _b, _fields[0], _fields.size() > 1 ? _fields[1] : none);
    _message.clear();
  }

  void Model::noise(Field& f, double rms)
  {
    if (!(rms > 0)) return;
    Array x(2 * _waves.size());
    _random.normal(x);
    const float each = static_cast<float>(rms / std::sqrt(4.0 * _waves.size()));
    for (int p = 0; p < _waves.size(); p++)
    {
      f.re[p] += each * x[2 * p];
      f.im[p] += each * x[2 * p + 1];
    }
  }

  Strengths Model::shells(const std::vector<double>& power, double factor) const
  {
    const double unit = 2 * M_PI / length();
    std::vector<double> sum(_waves.band + 2), mean(_waves.band + 2), count(_waves.band + 2);
    for (int p = 0; p < _waves.size(); p++)
    {
      const double k = std::sqrt(_waves.k2[p]);
      const int shell = static_cast<int>(std::lround(k / unit));
      sum[shell] += power[p];
      mean[shell] += k;
      count[shell]++;
    }
    Strengths out;
    for (std::size_t s = 1; s < sum.size(); s++)
      if (count[s] > 0)
      {
        out.k.push_back(mean[s] / count[s]);
        out.s.push_back(factor * sum[s] / count[s]);
      }
    return out;
  }
}
